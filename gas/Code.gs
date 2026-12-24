/**
 * 成長 OS 同步服務（Google Apps Script）
 *
 * 安裝步驟在成長 OS 的「設定 → 同步」。簡單來說：
 *   1. 把這份程式碼整份貼進試算表的「擴充功能 → Apps Script」
 *   2. 執行 setup，同意授權，從執行記錄複製同步金鑰
 *   3. 部署成「網頁應用程式」
 *
 * 只會使用自己建立的分頁「成長OS資料」與雲端硬碟資料夾「成長OS圖片」，不會動到其他分頁與檔案。
 */

const SHEET_NAME = '成長OS資料';
const FOLDER_NAME = '成長OS圖片';
const HEADERS = ['版本', '種類', 'ID', '最後更新', '標題', '刪除時間', '內容（請勿修改）'];
const CONTENT_COLUMN = 7;
/** 一個儲存格最多 5 萬字，長內容要拆成多格 */
const CELL_CHARS = 45000;
const MAX_CELLS = 10;
const WIDTH = CONTENT_COLUMN - 1 + MAX_CELLS;
/** 一次最多回傳幾筆，其餘由程式接著要 */
const PAGE = 500;

/** 第一次使用時執行一次；重複執行不會影響資料，只會再顯示一次金鑰 */
function setup() {
  const props = PropertiesService.getScriptProperties();
  props.setProperty('spreadsheetId', SpreadsheetApp.getActiveSpreadsheet().getId());
  if (!props.getProperty('key')) resetKey_();
  getSheet_();
  getFolder_();
  console.log('同步金鑰：' + props.getProperty('key'));
}

/** 金鑰外流時執行：舊金鑰立即失效，每台裝置都要重新連線 */
function changeKey() {
  resetKey_();
  setup();
}

function resetKey_() {
  const key = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
  PropertiesService.getScriptProperties().setProperty('key', key);
}

/** 用瀏覽器打開部署網址時顯示，方便確認部署成功 */
function doGet() {
  return ContentService.createTextOutput('成長 OS 同步服務運作中。');
}

function doPost(e) {
  let result;
  try {
    const body = JSON.parse(e.postData.contents);
    const key = PropertiesService.getScriptProperties().getProperty('key');
    if (!key) result = { ok: false, error: 'not_ready' };
    else if (body.key !== key) result = { ok: false, error: 'unauthorized' };
    else if (body.action === 'ping') result = { ok: true };
    else if (body.action === 'sync') result = sync_(body);
    else if (body.action === 'putImage') result = putImage_(body);
    else if (body.action === 'getImage') result = getImage_(body);
    else result = { ok: false, error: 'unknown_action' };
  } catch (error) {
    result = { ok: false, error: 'server', message: String(error) };
  }
  return ContentService.createTextOutput(JSON.stringify(result)).setMimeType(ContentService.MimeType.JSON);
}

/**
 * 寫入 changes，並回傳版本大於 since 的資料。
 * 同一筆資料以「最後更新」較晚的為準；沒有被接受的，會回傳試算表上的版本。
 */
function sync_(body) {
  const lock = LockService.getScriptLock();
  lock.waitLock(25000); // 多台裝置同時同步時排隊
  try {
    const props = PropertiesService.getScriptProperties();
    const sheet = getSheet_();
    const count = sheet.getLastRow() - 1;
    const index = count > 0 ? sheet.getRange(2, 1, count, 4).getValues() : [];
    const rowById = {};
    let rev = Number(props.getProperty('rev') || 0);
    index.forEach(function (row, i) {
      rowById[row[2]] = i;
      rev = Math.max(rev, Number(row[0]));
    });

    const accepted = [];
    const wanted = {}; // 要回傳的列
    const added = [];
    (body.changes || []).forEach(function (change) {
      const i = rowById[change.id];
      if (i !== undefined && String(index[i][3]) >= change.updatedAt) {
        wanted[i] = true;
        return;
      }
      const row = toRow_(++rev, change);
      if (i === undefined) added.push(row);
      else {
        writeRows_(sheet, i + 2, [row]);
        index[i] = row.slice(0, 4);
      }
      accepted.push(change.id);
    });
    if (added.length > 0) writeRows_(sheet, count + 2, added);
    props.setProperty('rev', String(rev));

    // 剛收下的不用再傳回去
    const isAccepted = {};
    accepted.forEach(function (id) { isAccepted[id] = true; });
    const newer = index
      .map(function (row, i) { return { i: i, rev: Number(row[0]), id: row[2] }; })
      .filter(function (r) { return r.rev > Number(body.since || 0) && !isAccepted[r.id]; })
      .sort(function (a, b) { return a.rev - b.rev; });
    const page = newer.slice(0, PAGE);
    page.forEach(function (r) { wanted[r.i] = true; });
    const more = newer.length > page.length;

    SpreadsheetApp.flush();
    return {
      ok: true,
      storeId: String(sheet.getSheetId()),
      accepted: accepted,
      records: readRecords_(sheet, Object.keys(wanted).map(Number)),
      cursor: more ? page[page.length - 1].rev : rev,
      more: more,
    };
  } finally {
    lock.releaseLock();
  }
}

function toRow_(rev, change) {
  // 開頭加上 | ，避免內容被試算表當成公式、數字或日期
  const cells = [];
  for (let at = 0; at < change.json.length; at += CELL_CHARS) cells.push('|' + change.json.slice(at, at + CELL_CHARS));
  if (cells.length > MAX_CELLS) throw new Error('單筆資料太長：' + change.id);
  while (cells.length < MAX_CELLS) cells.push('');
  const title = String(change.title || '').slice(0, 200);
  return [rev, change.collection, change.id, change.updatedAt, /^[=+\-@']/.test(title) ? ' ' + title : title, change.deletedAt || '']
    .concat(cells);
}

function writeRows_(sheet, start, rows) {
  const missing = start + rows.length - 1 - sheet.getMaxRows();
  if (missing > 0) sheet.insertRowsAfter(sheet.getMaxRows(), missing);
  sheet.getRange(start, 2, rows.length, WIDTH - 1).setNumberFormat('@'); // 純文字
  sheet.getRange(start, 1, rows.length, WIDTH).setValues(rows);
}

function readRecords_(sheet, indexes) {
  if (indexes.length === 0) return [];
  const first = Math.min.apply(null, indexes);
  const last = Math.max.apply(null, indexes);
  const rows = sheet.getRange(first + 2, 1, last - first + 1, WIDTH).getValues();
  return indexes.map(function (i) {
    const row = rows[i - first];
    const json = row.slice(CONTENT_COLUMN - 1).map(function (cell) { return String(cell).slice(1); }).join('');
    return { collection: row[1], id: row[2], json: json };
  });
}

function getSheet_() {
  const id = PropertiesService.getScriptProperties().getProperty('spreadsheetId');
  const file = SpreadsheetApp.openById(id);
  const existing = file.getSheetByName(SHEET_NAME);
  if (existing) return existing;
  const sheet = file.insertSheet(SHEET_NAME, file.getSheets().length);
  sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]).setFontWeight('bold');
  sheet.setFrozenRows(1);
  sheet.protect().setDescription('由成長 OS 自動更新').setWarningOnly(true); // 手動修改前會先提醒
  return sheet;
}

// ── 圖片：存在你的雲端硬碟，不會設成公開 ──────────

function getFolder_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('folderId');
  if (id) {
    try {
      const folder = DriveApp.getFolderById(id);
      if (!folder.isTrashed()) return folder;
    } catch (error) {
      // 資料夾已被刪除，往下重新建立
    }
  }
  const folder = DriveApp.createFolder(FOLDER_NAME);
  props.setProperty('folderId', folder.getId());
  return folder;
}

function putImage_(body) {
  const folder = getFolder_();
  if (!folder.getFilesByName(body.ref).hasNext()) {
    folder.createFile(Utilities.newBlob(Utilities.base64Decode(body.base64), body.type, body.ref));
  }
  return { ok: true };
}

function getImage_(body) {
  const files = getFolder_().getFilesByName(body.ref);
  if (!files.hasNext()) return { ok: true, found: false };
  const blob = files.next().getBlob();
  return { ok: true, found: true, type: blob.getContentType(), base64: Utilities.base64Encode(blob.getBytes()) };
}
