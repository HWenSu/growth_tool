/**
 * 成長 OS 同步服務（Google Apps Script）
 *
 * 安裝步驟在成長 OS 的「設定 → 同步」。簡單來說：
 *   1. 把這份程式碼整份貼進試算表的「擴充功能 → Apps Script」
 *   2. 執行 setup，同意授權，從執行記錄複製同步金鑰
 *   3. 部署成「網頁應用程式」
 *
 * 每週自動備份在成長 OS 的「設定 → 備份」開啟，存在雲端硬碟資料夾「成長OS備份」。
 *
 * 選用功能，在上方的函式選單選擇後按「執行」：
 *   enableDailyEmail／disableDailyEmail  每天早上寄今天的摘要給自己
 *   enableCalendar／disableCalendar      把截止日與里程碑放到 Google 日曆
 *
 * 收藏網址時，會用你的 Google 帳號在雲端打開那個公開網頁，讀取標題。
 *
 * 只會使用自己建立的分頁「成長OS資料」、雲端硬碟資料夾「成長OS圖片」「成長OS備份」與日曆「成長 OS」，
 * 不會動到其他分頁、檔案與日曆。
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
    else if (body.action === 'capture') result = capture_(body);
    else if (body.action === 'pageTitle') result = { ok: true, title: readTitle_(String(body.url || '')) };
    else if (body.action === 'weeklyBackup') result = weeklyBackup_(String(body.command));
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

// ── 從 iPhone 捷徑等地方直接存進來 ──────────────

/** 內容有網址就收進待讀，否則存到收件匣 */
function capture_(body) {
  const text = [body.title, body.text].filter(function (x) { return x; }).join('\n').trim();
  if (!text) return { ok: false, error: 'server', message: '沒有內容' };
  const found = /https?:\/\/[^\s<>"'「」『』（）《》，。、；：！？]+/i.exec(text);
  const now = new Date().toISOString();
  const item = { createdAt: now, updatedAt: now, deletedAt: null, tagIds: [] };
  let collection;
  if (found) {
    const url = found[0].replace(/[.,;:!?]+$/, '');
    collection = 'articles';
    item.id = 'art_' + Utilities.getUuid();
    item.url = url;
    item.title = text.replace(found[0], ' ').replace(/\s+/g, ' ').trim() || readTitle_(url) || url.replace(/^https?:\/\/(www\.)?/, '');
  } else {
    collection = 'ideas';
    item.id = 'idea_' + Utilities.getUuid();
    item.content = text;
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    const props = PropertiesService.getScriptProperties();
    const sheet = getSheet_();
    const last = sheet.getLastRow();
    const revs = last > 1 ? sheet.getRange(2, 1, last - 1, 1).getValues().map(function (r) { return Number(r[0]); }) : [];
    const rev = revs.reduce(function (a, b) { return Math.max(a, b); }, Number(props.getProperty('rev') || 0)) + 1;
    writeRows_(sheet, last + 1, [toRow_(rev, {
      collection: collection, id: item.id, updatedAt: now, deletedAt: null, title: item.title || text.split('\n')[0], json: JSON.stringify(item),
    })]);
    props.setProperty('rev', String(rev));
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
  return { ok: true, message: found ? '已收藏到待讀' : '已存到收件匣' };
}

// ── 讀取網頁標題 ──────────────────────────────

/** 讀不到時回傳空字串，不影響收藏 */
function readTitle_(url) {
  if (!/^https?:\/\//i.test(url)) return '';
  try {
    // YouTube 的網頁常常只回傳「YouTube」，改用官方提供的資訊
    if (/^https?:\/\/((www|m|music)\.)?(youtube\.com\/(watch|shorts|playlist)|youtu\.be\/)/i.test(url)) {
      const info = fetch_('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent(url));
      return info ? cleanTitle_(JSON.parse(info.getContentText()).title || '') : '';
    }
    const page = fetch_(url);
    return page ? findTitle_(decodePage_(page)) : '';
  } catch (error) {
    return '';
  }
}

function fetch_(url) {
  const response = UrlFetchApp.fetch(url, {
    muteHttpExceptions: true,
    headers: { 'Accept': 'text/html,application/xhtml+xml', 'Accept-Language': 'zh-TW,zh;q=0.9,en;q=0.8' },
  });
  // 找不到、需要登入或擋下程式的頁面，標題都不是文章的標題
  return response.getResponseCode() === 200 ? response : null;
}

/** 依網頁標示的編碼讀取，較舊的中文網站可能是 Big5 */
function decodePage_(response) {
  const headers = response.getHeaders();
  const type = String(headers['Content-Type'] || headers['content-type'] || '');
  if (type && !/html/i.test(type)) return ''; // PDF、圖片等
  const text = response.getContentText('UTF-8');
  const found = /charset=["']?([\w-]+)/i.exec(type) || /<meta[^>]+charset=["']?([\w-]+)/i.exec(text.slice(0, 5000));
  if (!found || /^utf-?8$/i.test(found[1])) return text;
  try {
    return response.getContentText(found[1]);
  } catch (error) {
    return text;
  }
}

/** 優先用分享用的標題，通常不會多帶網站名稱 */
function findTitle_(html) {
  const head = html.slice(0, 1000000).replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style|svg)\b[\s\S]*?<\/\1>/gi, '');
  const metas = {};
  (head.match(/<meta\b(?:"[^"]*"|'[^']*'|[^'">])*>/gi) || []).forEach(function (tag) {
    const name = /\b(?:property|name)\s*=\s*["']?([\w:.-]+)/i.exec(tag);
    const content = /\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(tag);
    if (name && content && !metas[name[1].toLowerCase()]) metas[name[1].toLowerCase()] = content[1] || content[2] || '';
  });
  const title = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(head);
  return cleanTitle_(metas['og:title'] || metas['twitter:title'] || (title ? title[1] : ''));
}

const ENTITIES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', hellip: '…', mdash: '—', ndash: '–',
  lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', middot: '·', bull: '•', laquo: '«', raquo: '»', copy: '©', reg: '®', trade: '™',
};

function cleanTitle_(text) {
  return String(text)
    .replace(/&(#x[\da-f]+|#\d+|\w+);/gi, function (all, code) {
      if (code[0] !== '#') return ENTITIES[code] || all;
      const point = /^#x/i.test(code) ? parseInt(code.slice(2), 16) : Number(code.slice(1));
      return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : '';
    })
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 300);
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
  return openFolder_('folderId', FOLDER_NAME);
}

/** 打開自己建立過的資料夾；被刪除時重新建立 */
function openFolder_(property, name) {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty(property);
  if (id) {
    try {
      const folder = DriveApp.getFolderById(id);
      if (!folder.isTrashed()) return folder;
    } catch (error) {
      // 資料夾已被刪除，往下重新建立
    }
  }
  const folder = DriveApp.createFolder(name);
  props.setProperty(property, folder.getId());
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

// ── 每週自動備份 ──────────────────────────────

const BACKUP_FOLDER_NAME = '成長OS備份';
const BACKUP_KEEP = 8;
/** 只整理這個格式的檔案，資料夾裡的其他檔案不會動 */
const BACKUP_FILE = /^成長OS備份 \d{4}-\d{2}-\d{2}\.json$/;

/** 由成長 OS 的設定頁呼叫 */
function weeklyBackup_(command) {
  if (command === 'on') {
    saveWeeklyBackup(); // 先確定能備份才開啟
    removeTriggers_('saveWeeklyBackup');
    ScriptApp.newTrigger('saveWeeklyBackup').timeBased().onWeekDay(ScriptApp.WeekDay.SUNDAY).atHour(3).inTimezone(timeZone_()).create();
  } else if (command === 'off') removeTriggers_('saveWeeklyBackup');
  else if (command === 'now') saveWeeklyBackup();

  const lastAt = PropertiesService.getScriptProperties().getProperty('lastBackupAt') || '';
  return {
    ok: true,
    enabled: ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'saveWeeklyBackup'; }),
    lastAt: lastAt,
    folderUrl: lastAt ? openFolder_('backupFolderId', BACKUP_FOLDER_NAME).getUrl() : '',
  };
}

/** 存成可以直接用「從檔案匯入」還原的格式。圖片已經在「成長OS圖片」，不重複存 */
function saveWeeklyBackup() {
  const lock = LockService.getScriptLock();
  lock.waitLock(25000); // 不要讀到同步寫到一半的內容
  let rows;
  try {
    const sheet = getSheet_();
    const count = sheet.getLastRow() - 1;
    rows = count > 0 ? sheet.getRange(2, 1, count, WIDTH).getValues() : [];
  } finally {
    lock.releaseLock();
  }
  const collections = {};
  let saved = 0;
  rows.forEach(function (row) {
    if (!row[2]) return;
    try {
      const item = JSON.parse(row.slice(CONTENT_COLUMN - 1).map(function (cell) { return String(cell).slice(1); }).join(''));
      if (!collections[row[1]]) collections[row[1]] = [];
      collections[row[1]].push(item);
      saved++;
    } catch (error) {
      // 內容被手動改壞的略過，其他的照樣備份
    }
  });
  // 空的備份沒有用，也不能把之前好的擠掉
  if (saved === 0) throw new Error('試算表裡沒有可以備份的資料，請先同步一次。');

  const now = new Date().toISOString();
  const folder = openFolder_('backupFolderId', BACKUP_FOLDER_NAME);
  const old = [];
  const files = folder.getFiles();
  while (files.hasNext()) {
    const file = files.next();
    if (BACKUP_FILE.test(file.getName())) old.push(file);
  }
  const name = BACKUP_FOLDER_NAME + ' ' + dayKey_() + '.json';
  folder.createFile(name, JSON.stringify({
    app: 'growth-os', backupVersion: 1, exportedAt: now, collections: collections, unreadable: {}, images: {},
  }), 'application/json');
  PropertiesService.getScriptProperties().setProperty('lastBackupAt', now);

  // 新的存好之後才整理舊的；移到垃圾桶，30 天內還能救回來
  old.sort(function (a, b) { return a.getName() < b.getName() ? 1 : -1; });
  old.filter(function (file) { return file.getName() === name; }).forEach(function (file) { file.setTrashed(true); });
  old.filter(function (file) { return file.getName() !== name; }).slice(BACKUP_KEEP - 1).forEach(function (file) { file.setTrashed(true); });
}

// ── 每日摘要與日曆共用 ─────────────────────────

/** 讀出指定種類、沒有刪除的資料 */
function readAll_(collections) {
  const result = {};
  collections.forEach(function (name) { result[name] = []; });
  const sheet = getSheet_();
  const count = sheet.getLastRow() - 1;
  if (count < 1) return result;
  sheet.getRange(2, 1, count, WIDTH).getValues().forEach(function (row) {
    if (!result[row[1]] || row[5]) return;
    try {
      result[row[1]].push(JSON.parse(row.slice(CONTENT_COLUMN - 1).map(function (cell) { return String(cell).slice(1); }).join('')));
    } catch (error) {
      // 內容被手動改壞的略過
    }
  });
  return result;
}

function timeZone_() {
  return SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('spreadsheetId')).getSpreadsheetTimeZone();
}

function dayKey_(offset) {
  return Utilities.formatDate(new Date(Date.now() + (offset || 0) * 86400000), timeZone_(), 'yyyy-MM-dd');
}

/** 還沒達成、有日期的里程碑；暫停、構想與已完成的專案不算 */
function openMilestones_(projects) {
  const list = [];
  projects.forEach(function (p) {
    if (p.status !== 'active' && p.status !== 'planned') return;
    (p.milestones || []).forEach(function (m) {
      if (!m.done && m.dueDate) list.push({ id: m.id, title: p.title + '：' + m.title, dueDate: m.dueDate });
    });
  });
  return list;
}

function removeTriggers_(name) {
  ScriptApp.getProjectTriggers().forEach(function (trigger) {
    if (trigger.getHandlerFunction() === name) ScriptApp.deleteTrigger(trigger);
  });
}

function byDue_(a, b) {
  return a.dueDate < b.dueDate ? -1 : a.dueDate > b.dueDate ? 1 : 0;
}

// ── 每日摘要 Email ────────────────────────────

const EMAIL_HOUR = 7;

/** 開啟每日摘要，並馬上寄一封測試。想改時間就修改上面的 EMAIL_HOUR 再執行一次 */
function enableDailyEmail() {
  removeTriggers_('sendDailyEmail');
  ScriptApp.newTrigger('sendDailyEmail').timeBased().atHour(EMAIL_HOUR).everyDays(1).inTimezone(timeZone_()).create();
  const sent = sendDailyEmail();
  console.log('已開啟，每天早上 ' + EMAIL_HOUR + ' 點多寄出。' + (sent ? '已寄出一封測試。' : '今天沒有需要提醒的事，所以沒有寄測試信。'));
}

function disableDailyEmail() {
  removeTriggers_('sendDailyEmail');
  console.log('已關閉每日摘要。');
}

/** 沒有需要提醒的事就不寄，回傳有沒有寄出 */
function sendDailyEmail() {
  const data = readAll_(['tasks', 'projects', 'cards', 'ideas', 'habits']);
  const today = dayKey_();
  const soon = dayKey_(7);
  const weekday = Number(Utilities.formatDate(new Date(), timeZone_(), 'u'));
  const short = function (date) { return Number(date.slice(5, 7)) + '/' + Number(date.slice(8)); };

  const open = data.tasks.filter(function (t) { return t.status !== 'done' && t.dueDate; }).sort(byDue_);
  const line = function (x) { return x.title + '（' + short(x.dueDate) + '）'; };
  const sections = [
    { title: '已逾期', lines: open.filter(function (t) { return t.dueDate < today; }).map(line) },
    { title: '今天到期', lines: open.filter(function (t) { return t.dueDate === today; }).map(function (t) { return t.title; }) },
    { title: '一週內的里程碑', lines: openMilestones_(data.projects).filter(function (m) { return m.dueDate <= soon; }).sort(byDue_).map(line) },
    {
      title: '今天的習慣',
      lines: data.habits.filter(function (h) {
        const f = h.frequency || { type: 'daily' };
        return !h.archived && (f.type === 'daily' || (f.type === 'weekdays' && f.days.indexOf(weekday) >= 0));
      }).map(function (h) { return h.title; }),
    },
  ].filter(function (s) { return s.lines.length > 0; });
  const cards = data.cards.filter(function (c) { return !c.dueOn || c.dueOn <= today; }).length;
  const inbox = data.ideas.filter(function (i) { return !i.status || i.status === 'inbox'; }).length;
  const others = [];
  if (cards > 0) others.push('語言卡片 ' + cards + ' 張要複習');
  if (inbox > 0) others.push('收件匣有 ' + inbox + ' 則待整理');
  if (others.length > 0) sections.push({ title: '其他', lines: others });
  if (sections.length === 0) return false;

  const escape = function (text) {
    return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  };
  MailApp.sendEmail({
    to: Session.getEffectiveUser().getEmail(),
    subject: '今天的安排 ' + short(today),
    name: '成長 OS',
    body: sections.map(function (s) { return s.title + '\n' + s.lines.map(function (l) { return '- ' + l; }).join('\n'); }).join('\n\n'),
    htmlBody: '<div style="font-size:16px;line-height:1.6">' + sections.map(function (s) {
      return '<h3 style="margin:20px 0 4px;font-size:16px">' + s.title + '</h3><ul style="margin:0;padding-left:20px">'
        + s.lines.map(function (l) { return '<li>' + escape(l) + '</li>'; }).join('') + '</ul>';
    }).join('') + '</div>',
  });
  return true;
}

// ── Google 日曆 ──────────────────────────────

const CALENDAR_NAME = '成長 OS';

/** 開啟日曆，每小時更新一次。只從成長 OS 寫到日曆，在日曆上修改不會傳回來 */
function enableCalendar() {
  removeTriggers_('updateCalendar');
  ScriptApp.newTrigger('updateCalendar').timeBased().everyHours(1).create();
  updateCalendar();
  console.log('已開啟，請在 Google 日曆查看「' + CALENDAR_NAME + '」。');
}

function disableCalendar() {
  removeTriggers_('updateCalendar');
  console.log('已停止更新。不需要「' + CALENDAR_NAME + '」日曆時，可以在 Google 日曆的設定裡刪除。');
}

function getCalendar_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('calendarId');
  const existing = id && CalendarApp.getCalendarById(id);
  if (existing) return existing;
  const calendar = CalendarApp.createCalendar(CALENDAR_NAME, { timeZone: timeZone_() });
  props.setProperty('calendarId', calendar.getId());
  return calendar;
}

/** 比對後只更動有變化的活動 */
function updateCalendar() {
  const data = readAll_(['tasks', 'projects']);
  const from = dayKey_(-30);
  const to = dayKey_(400);
  const wanted = {};
  data.tasks.forEach(function (t) {
    if (t.status !== 'done' && t.dueDate) wanted['task:' + t.id] = { title: t.title, date: t.dueDate };
  });
  openMilestones_(data.projects).forEach(function (m) {
    wanted['milestone:' + m.id] = { title: '里程碑｜' + m.title, date: m.dueDate };
  });

  const calendar = getCalendar_();
  const day = function (key) { return new Date(Number(key.slice(0, 4)), Number(key.slice(5, 7)) - 1, Number(key.slice(8))); };
  // 範圍比要放的日期多幾天，時區不同時才不會漏掉邊緣的活動而重複建立
  calendar.getEvents(day(dayKey_(-35)), day(dayKey_(405))).forEach(function (event) {
    const id = event.getTag('growthId');
    if (!id) return; // 使用者自己加的，不碰
    const item = wanted[id];
    if (!item) {
      event.deleteEvent();
      return;
    }
    delete wanted[id];
    if (event.getTitle() !== item.title) event.setTitle(item.title);
    if (event.getTag('growthDate') !== item.date) {
      event.setAllDayDate(day(item.date));
      event.setTag('growthDate', item.date);
    }
  });
  Object.keys(wanted).forEach(function (id) {
    const item = wanted[id];
    if (item.date < from || item.date > to) return;
    calendar.createAllDayEvent(item.title, day(item.date)).setTag('growthId', id).setTag('growthDate', item.date);
  });
}
