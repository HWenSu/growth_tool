import { readFileSync } from 'node:fs';

/** 模擬 Google Apps Script 環境，直接執行 gas/Code.gs。只實作用得到的部分，並模仿會踩到的限制 */
export function createFakeGas(path = 'gas/Code.gs') {
  const props = new Map<string, string>();
  let uuid = 0;
  let sheetId = 100;

  class Sheet {
    cells: unknown[][] = [];
    maxRows = 5;
    id = ++sheetId;
    readonly name: string;
    constructor(name: string) {
      this.name = name;
    }
    getSheetId = () => this.id;
    getLastRow = () => this.cells.reduce((last, row, i) => (row?.some((c) => c !== '') ? i + 1 : last), 0);
    getMaxRows = () => this.maxRows;
    insertRowsAfter = (_after: number, count: number) => void (this.maxRows += count);
    setFrozenRows = () => {};
    protect = () => ({ setDescription: () => ({ setWarningOnly: () => {} }) });
    getRange(row: number, col: number, rows: number, cols: number) {
      if (row < 1 || rows < 1 || row + rows - 1 > this.maxRows || col + cols - 1 > 26) throw new Error('範圍超出工作表');
      const range = {
        getValues: () =>
          Array.from({ length: rows }, (_, r) =>
            Array.from({ length: cols }, (_, c) => this.cells[row - 1 + r]?.[col - 1 + c] ?? '')),
        setValues: (values: unknown[][]) => {
          if (values.length !== rows || values.some((v) => v.length !== cols)) throw new Error('資料大小與範圍不符');
          values.forEach((v, r) => {
            const target = (this.cells[row - 1 + r] ??= Array(26).fill(''));
            v.forEach((cell, c) => {
              if (typeof cell === 'string' && cell.length > 50_000) throw new Error('儲存格超過 50000 字');
              target[col - 1 + c] = typeof cell === 'string' && cell.startsWith('=') ? '#ERROR!' : cell;
            });
          });
          return range;
        },
        setNumberFormat: () => range,
        setFontWeight: () => range,
      };
      return range;
    }
  }

  const sheets: Sheet[] = [new Sheet('我的待辦')];
  const file = {
    getId: () => 'spreadsheet',
    getSpreadsheetTimeZone: () => 'Asia/Taipei',
    getSheets: () => sheets,
    getSheetByName: (name: string) => sheets.find((s) => s.name === name) ?? null,
    insertSheet: (name: string) => {
      const sheet = new Sheet(name);
      sheets.push(sheet);
      return sheet;
    },
  };
  const images = new Map<string, { type: string; bytes: number[] }>();
  const folder = {
    getId: () => 'folder',
    isTrashed: () => false,
    getFilesByName: (name: string) => {
      const image = images.get(name);
      return {
        hasNext: () => !!image,
        next: () => ({ getBlob: () => ({ getContentType: () => image!.type, getBytes: () => image!.bytes }) }),
      };
    },
    createFile: (blob: { name: string; type: string; bytes: number[] }) => images.set(blob.name, blob),
  };
  /** 備份資料夾 */
  let backups: { name: string; content: string }[] = [];
  const backupFolder = {
    getId: () => 'backups',
    getUrl: () => 'https://drive.google.com/drive/folders/backups',
    isTrashed: () => false,
    getFiles: () => {
      const list = backups.map((file) => ({ getName: () => file.name, setTrashed: () => (backups = backups.filter((x) => x !== file)) }));
      return { hasNext: () => list.length > 0, next: () => list.shift()! };
    },
    createFile: (name: string, content: string) => backups.push({ name, content }),
  };
  const mails: { to: string; subject: string; body: string; htmlBody: string }[] = [];
  let triggers: { name: string; getHandlerFunction: () => string }[] = [];
  const trigger = (name: string) => {
    const builder: Record<string, unknown> = {};
    for (const step of ['timeBased', 'atHour', 'everyDays', 'everyHours', 'onWeekDay', 'inTimezone']) builder[step] = () => builder;
    builder.create = () => triggers.push({ name, getHandlerFunction: () => name });
    return builder;
  };
  const events: { title: string; date: Date; tags: Map<string, string> }[] = [];
  let eventWrites = 0;
  const wrap = (event: (typeof events)[number]) => {
    const api = {
      getTag: (k: string) => event.tags.get(k) ?? null,
      setTag: (k: string, v: string) => (event.tags.set(k, v), api),
      getTitle: () => event.title,
      setTitle: (t: string) => (eventWrites++, (event.title = t), api),
      setAllDayDate: (d: Date) => (eventWrites++, (event.date = d), api),
      deleteEvent: () => (eventWrites++, void events.splice(events.indexOf(event), 1)),
    };
    return api;
  };
  const calendar = {
    getId: () => 'calendar',
    getEvents: (from: Date, to: Date) => events.filter((e) => e.date >= from && e.date < to).map(wrap),
    createAllDayEvent: (title: string, date: Date) => {
      eventWrites++;
      const event = { title, date, tags: new Map<string, string>() };
      events.push(event);
      return wrap(event);
    },
  };
  let calendars = 0;
  /** 假的網頁：網址對應到狀態、內容與編碼 */
  const pages = new Map<string, { status?: number; type?: string; bytes: Uint8Array }>();
  const globals = {
    UrlFetchApp: {
      fetch: (url: string) => {
        const page = pages.get(url);
        if (!page) throw new Error('DNS error');
        return {
          getResponseCode: () => page.status ?? 200,
          getHeaders: () => ({ 'Content-Type': page.type ?? 'text/html' }),
          getContentText: (charset = 'utf-8') => new TextDecoder(charset).decode(page.bytes),
        };
      },
    },
    MailApp: { sendEmail: (mail: (typeof mails)[number]) => mails.push(mail) },
    Session: { getEffectiveUser: () => ({ getEmail: () => 'me@example.com' }) },
    ScriptApp: {
      WeekDay: { SUNDAY: 7 },
      newTrigger: trigger,
      getProjectTriggers: () => [...triggers],
      deleteTrigger: (t: (typeof triggers)[number]) => (triggers = triggers.filter((x) => x !== t)),
    },
    CalendarApp: {
      getCalendarById: () => (calendars > 0 ? calendar : null),
      createCalendar: () => (calendars++, calendar),
    },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k: string) => props.get(k) ?? null,
        setProperty: (k: string, v: string) => props.set(k, v),
      }),
    },
    SpreadsheetApp: { getActiveSpreadsheet: () => file, openById: () => file, flush: () => {} },
    LockService: { getScriptLock: () => ({ waitLock: () => {}, releaseLock: () => {} }) },
    DriveApp: {
      createFolder: (name: string) => (name.includes('備份') ? backupFolder : folder),
      getFolderById: (id: string) => (id === 'backups' ? backupFolder : folder),
    },
    Utilities: {
      formatDate: (date: Date, timeZone: string, format: string) => {
        const day = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
        return format === 'u' ? String(new Date(`${day}T00:00:00Z`).getUTCDay() || 7) : day;
      },
      getUuid: () => `0000-${++uuid}`,
      base64Decode: (s: string) => [...Buffer.from(s, 'base64')],
      base64Encode: (b: number[]) => Buffer.from(b).toString('base64'),
      newBlob: (bytes: number[], type: string, name: string) => ({ bytes, type, name }),
    },
    ContentService: {
      MimeType: { JSON: 'json' },
      createTextOutput: (text: string) => ({ text, setMimeType: () => ({ text }) }),
    },
    console: { log: () => {} },
  };
  const script = new Function(
    ...Object.keys(globals),
    `${readFileSync(path, 'utf8')}\nreturn { setup, changeKey, doPost, enableDailyEmail, disableDailyEmail, sendDailyEmail, enableCalendar, disableCalendar, updateCalendar, saveWeeklyBackup };`,
  )(...Object.values(globals)) as Record<
    'setup' | 'changeKey' | 'enableDailyEmail' | 'disableDailyEmail' | 'sendDailyEmail' | 'enableCalendar' | 'disableCalendar' | 'updateCalendar' | 'saveWeeklyBackup', () => void
  > & { doPost(e: object): { text: string } };

  return {
    ...script,
    sheets,
    images,
    backups: () => backups,
    addBackupFile: (name: string) => backups.push({ name, content: '' }),
    pages,
    setPage: (url: string, html: string, extra: { status?: number; type?: string } = {}) =>
      void pages.set(url, { bytes: new TextEncoder().encode(html), ...extra }),
    mails,
    events,
    eventWrites: () => eventWrites,
    triggers: () => triggers.map((t) => t.name),
    key: () => props.get('key')!,
    post: (contents: string) => script.doPost({ postData: { contents } }).text,
  };
}
