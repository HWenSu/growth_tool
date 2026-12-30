import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '@/app/App';
import { createBackup, restoreBackup } from '@/core/backup';
import { ensureTag } from '@/core/services/tags';
import { addTask, setTaskDone } from '@/core/services/tasks';
import { loadAll, useHabitLogs, useTags, useTasks } from '@/core/store';
import { checkUrl, parseConnectCode, readConfig, readState, toConnectCode, useSync } from '@/core/sync/config';
import { connect, resumeSync, startAutoSync, syncNow } from '@/core/sync/engine';
import { createFakeGas } from './fakeGas';
import { dumpStored, resetStorage } from './storage';

vi.mock('@/core/images', async (original) => ({
  ...(await original<object>()), readAllImages: async () => [], writeImages: async () => {}, deleteImages: async () => {}, readImageRefs: async () => [],
}));
vi.mock('@/core/backup/snapshots', () => ({ saveSnapshot: async () => {}, listSnapshots: async () => [], readSnapshot: async () => undefined }));

const URL_ = 'https://script.google.com/macros/s/AKfy_test/exec';
let gas: ReturnType<typeof createFakeGas>;
let online: boolean;
let calls: { action: string; changes?: unknown[] }[];

/** 用瀏覽器儲存內容的快照模擬多台裝置 */
const devices = new Map<string, { local: Record<string, string>; data: Record<string, string> }>();
let current = 'A';
async function use(name: string) {
  devices.set(current, { local: { ...localStorage }, data: await dumpStored() });
  const next = devices.get(name);
  await resetStorage(next?.data);
  Object.entries(next?.local ?? {}).forEach(([k, v]) => localStorage.setItem(k, v));
  current = name;
  useSync.setState({ config: readConfig(), error: null, needsAttention: false });
  await loadAll();
}
const join = () => connect(URL_, gas.key());
const tasks = () => useTasks.getState().items;
const titles = () => tasks().map((t) => t.title).sort();
const at = (iso: string) => vi.setSystemTime(new Date(iso));

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-24T08:00:00Z') });
  localStorage.clear();
  devices.clear();
  current = 'A';
  gas = createFakeGas();
  gas.setup();
  online = true;
  calls = [];
  useSync.setState({ config: null, error: null, needsAttention: false, lastSyncedAt: null, phase: 'idle' });
  vi.stubGlobal('fetch', async (_url: string, init: { body: string }) => {
    if (!online) throw new TypeError('Failed to fetch');
    calls.push(JSON.parse(init.body));
    return new Response(gas.post(init.body));
  });
  window.scrollTo = vi.fn(() => Promise.resolve()) as never;
  await loadAll();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('兩台裝置', () => {
  it('第一次連線合併兩邊；之後的新增、修改、刪除都會傳過去', async () => {
    await addTask({ title: '電腦的' });
    await join();
    await use('B');
    await addTask({ title: '手機的' });
    await join();
    expect(titles()).toEqual(['手機的', '電腦的']);

    at('2026-12-24T09:00:00Z');
    const mine = tasks().find((t) => t.title === '電腦的')!;
    await useTasks.getState().update(mine.id, { title: '手機改過' });
    await syncNow();
    await use('A');
    await syncNow();
    expect(titles()).toEqual(['手機改過', '手機的']);

    at('2026-12-24T10:00:00Z');
    await useTasks.getState().remove(mine.id);
    await syncNow();
    await use('B');
    await syncNow();
    expect(titles()).toEqual(['手機的']);
    await useTasks.getState().restore(mine.id);
    await syncNow();
    await use('A');
    await syncNow();
    expect(titles()).toEqual(['手機改過', '手機的']);
  });

  it('離線時兩邊改同一筆，以較晚的為準，順序不影響結果', async () => {
    const t = await addTask({ title: '原本' });
    await join();
    await use('B');
    await join();
    at('2026-12-24T09:00:00Z');
    await useTasks.getState().update(t.id, { title: 'B 先改' });
    await use('A');
    at('2026-12-24T09:05:00Z');
    await useTasks.getState().update(t.id, { title: 'A 後改' });
    await syncNow();
    await use('B');
    await syncNow();
    expect(titles()).toEqual(['A 後改']);
    await use('A');
    await syncNow();
    expect(titles()).toEqual(['A 後改']);
  });

  it('時鐘較慢的裝置，改完的內容不會被當成舊資料', async () => {
    const t = await addTask({ title: '原本' });
    await join();
    await use('B');
    await join();
    at('2026-12-24T07:30:00Z');
    await setTaskDone(t.id, true);
    await syncNow();
    expect(tasks()[0]!.status).toBe('done');
    await use('A');
    await syncNow();
    expect(tasks()[0]!.status).toBe('done');
  });

  it('同名標籤會合併，資料改用同一個', async () => {
    const a = await ensureTag('設計');
    await addTask({ title: 'A', tagIds: [a.id] });
    await join();
    await use('B');
    const b = await ensureTag('設計');
    await addTask({ title: 'B', tagIds: [b.id] });
    await join();
    await syncNow();
    await use('A');
    await syncNow();
    const [tag, ...others] = useTags.getState().items;
    expect(others).toEqual([]);
    expect(tasks().map((t) => t.tagIds)).toEqual([[tag!.id], [tag!.id]]);
  });
});

describe('穩定性', () => {
  it('只上傳有變動的；沒有變動時不連線', async () => {
    await addTask({ title: '一' });
    await join();
    calls.length = 0;
    await syncNow({ onlyIfChanged: true });
    expect(calls).toEqual([]);
    await addTask({ title: '二' });
    await syncNow({ onlyIfChanged: true });
    expect(calls.map((c) => c.changes?.length)).toEqual([1]);
  });

  it('大量資料分批上傳與下載，不遺漏', async () => {
    for (let i = 0; i < 620; i++) await useHabitLogs.getState().add({ habitId: 'h', date: '2026-12-24' }, `hlog_${i}`);
    await join();
    expect(gas.sheets[1]!.getLastRow()).toBe(621);
    await use('B');
    calls.length = 0;
    await join();
    expect(useHabitLogs.getState().items).toHaveLength(620);
    expect(calls.filter((c) => c.action === 'sync')).toHaveLength(2);
  });

  it('長筆記、像公式的標題都能完整來回', async () => {
    const noteHtml = `<p>${'="長'.repeat(40_000)}</p>`;
    await addTask({ title: '=SUM(A1)', noteHtml });
    await join();
    await use('B');
    await join();
    expect(tasks()[0]).toMatchObject({ title: '=SUM(A1)', noteHtml });
    expect(gas.sheets[0]!.cells).toEqual([]); // 不動到其他分頁
  });

  it('離線時資料照存，恢復後補上', async () => {
    await join();
    online = false;
    await addTask({ title: '離線新增' });
    await syncNow();
    expect(useSync.getState()).toMatchObject({ needsAttention: false });
    expect(useSync.getState().error).toContain('連不到');
    await syncNow();
    await syncNow();
    expect(useSync.getState().needsAttention).toBe(true);
    online = true;
    await syncNow();
    expect(useSync.getState()).toMatchObject({ error: null, needsAttention: false });
    expect(gas.sheets[1]!.getLastRow()).toBe(2);
  });

  it('已寫入但沒收到回應，重試不會重複', async () => {
    await join();
    await addTask({ title: '一' });
    const normal = globalThis.fetch;
    vi.stubGlobal('fetch', async (_: string, init: { body: string }) => {
      gas.post(init.body);
      throw new TypeError('斷線');
    });
    await syncNow();
    vi.stubGlobal('fetch', normal);
    await syncNow();
    expect(gas.sheets[1]!.getLastRow()).toBe(2);
    expect(titles()).toEqual(['一']);
  });

  it('同步途中的編輯不會被蓋掉', async () => {
    const t = await addTask({ title: '原本' });
    await join();
    await use('B');
    await join();
    at('2026-12-24T09:00:00Z');
    await useTasks.getState().update(t.id, { title: 'B' });
    await syncNow();
    await use('A');
    const normal = globalThis.fetch;
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      const res = await normal(url, init);
      at('2026-12-24T09:01:00Z');
      if (tasks()[0]!.title === '原本') await useTasks.getState().update(t.id, { title: 'A 途中' });
      return res;
    });
    await syncNow();
    expect(titles()).toEqual(['A 途中']);
    await syncNow();
    expect(gas.sheets[1]!.cells[1]![4]).toBe('A 途中');
  });

  it('資料分頁被刪掉時，自動重建並重新上傳', async () => {
    await addTask({ title: '一' });
    await join();
    gas.sheets.pop();
    await syncNow();
    expect(gas.sheets[1]!.getLastRow()).toBe(2);
    expect(titles()).toEqual(['一']);
  });

  it('讀不懂的資料略過並提示，不影響其他資料', async () => {
    await addTask({ title: '好的' });
    await addTask({ title: '壞的' });
    await join();
    gas.sheets[1]!.cells[2]![6] = '|{壞掉';
    await use('B');
    await join();
    expect(titles()).toEqual(['好的']);
    expect(useSync.getState().error).toContain('較新的版本');
    expect(readState().skipped).toBe(true);
  });

  it('手機切走時連線被凍結，切回來會重新同步', async () => {
    await join();
    const stop = startAutoSync();
    await syncNow();
    const normal = globalThis.fetch;
    vi.stubGlobal('fetch', (_: string, init: RequestInit) =>
      new Promise((_resolve, reject) => init.signal!.addEventListener('abort', () => reject(new Error('aborted')))));
    void syncNow();
    await waitFor(() => expect(useSync.getState().phase).toBe('syncing'));
    vi.stubGlobal('fetch', normal);
    const task = await addTask({ title: '卡住時新增' });
    document.dispatchEvent(new Event('visibilitychange'));
    await waitFor(() => expect(gas.sheets[1]!.cells[1]?.[2]).toBe(task.id));
    await waitFor(() => expect(useSync.getState()).toMatchObject({ phase: 'idle', error: null }));
    stop();
  });

  it('編輯後幾秒自動上傳', async () => {
    await join();
    const stop = startAutoSync();
    await syncNow();
    await addTask({ title: '自動' });
    await waitFor(() => expect(gas.sheets[1]!.getLastRow()).toBe(2), { timeout: 4500 });
    stop();
  }, 6000);
});

describe('匯入備份', () => {
  const setup = async () => {
    await addTask({ title: '備份裡的' });
    await join();
    const backup = await createBackup();
    at('2026-12-24T09:00:00Z');
    await useTasks.getState().update(tasks()[0]!.id, { title: '後來改的' });
    await addTask({ title: '後來加的' });
    await syncNow();
    await restoreBackup(backup);
    expect(titles()).toEqual(['備份裡的']);
    calls.length = 0;
    await syncNow();
    expect(calls).toEqual([]); // 暫停中
  };

  it('以這台為準：其他裝置也變成備份的內容', async () => {
    await setup();
    await resumeSync('overwrite');
    expect(titles()).toEqual(['備份裡的']);
    await use('B');
    await join();
    expect(titles()).toEqual(['備份裡的']);
  });

  it('合併：較新的版本優先', async () => {
    await setup();
    await resumeSync('merge');
    expect(titles()).toEqual(['後來加的', '後來改的']);
  });

  it('備份檔不含同步金鑰', async () => {
    await join();
    expect(JSON.stringify(await createBackup())).not.toContain(gas.key());
  });
});

describe('設定頁', () => {
  const open = () => {
    window.location.hash = '#/settings';
    render(<App />);
  };
  const submit = () => fireEvent.click(screen.getByRole('button', { name: '連線並同步' }));

  it('檢查網址與金鑰，成功後顯示狀態', async () => {
    open();
    const address = screen.getByLabelText('部署網址，或另一台裝置的連線碼');
    fireEvent.change(address, { target: { value: URL_.replace('/exec', '/dev') } });
    submit();
    expect((await screen.findByRole('alert')).textContent).toContain('/exec');
    fireEvent.change(address, { target: { value: URL_ } });
    fireEvent.change(screen.getByLabelText('同步金鑰'), { target: { value: '錯的' } });
    submit();
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('金鑰不正確'));
    expect(readConfig()).toBeNull();
    fireEvent.change(screen.getByLabelText('同步金鑰'), { target: { value: gas.key() } });
    submit();
    await screen.findByText(/^上次同步/);
  });

  it('沒連線的裝置會提示，點了前往設定；連線後改顯示同步時間', async () => {
    window.location.hash = '#/tasks';
    render(<App />);
    fireEvent.click(screen.getByRole('link', { name: '尚未連接同步' }));
    await screen.findByRole('button', { name: '連線並同步' });
    cleanup();
    await join();
    window.location.hash = '#/';
    render(<App />);
    expect(screen.queryByRole('link', { name: '尚未連接同步' })).toBeNull();
    expect(screen.getByRole('button', { name: /^已同步/ })).toBeTruthy();
  });

  it('第二台只要貼連線碼', async () => {
    open();
    const code = toConnectCode({ url: URL_, key: gas.key(), paused: false });
    fireEvent.change(screen.getByLabelText('部署網址，或另一台裝置的連線碼'), { target: { value: ` ${code}\n` } });
    expect(screen.queryByLabelText('同步金鑰')).toBeNull();
    submit();
    await screen.findByText(/^上次同步/);
  });

  it('更換金鑰後，舊金鑰失效並在畫面上提示', async () => {
    await join();
    gas.changeKey();
    await syncNow();
    open();
    expect(screen.getAllByRole('alert')[0]!.textContent).toContain('金鑰不正確');
  });

  it('網址與連線碼格式', () => {
    expect(checkUrl(URL_)).toBeNull();
    expect(checkUrl('https://script.google.com/a/macros/example.com/s/AKfy-1/exec')).toBeNull();
    expect(checkUrl('https://script.google.com.evil.com/macros/s/x/exec')).not.toBeNull();
    expect(parseConnectCode('growth-os-sync:壞掉')).toBeNull();
    expect(parseConnectCode(URL_)).toBeNull();
  });
});

it('瀏覽器把資料清掉但還記得同步進度時，會從雲端重新下載', async () => {
  await addTask({ title: '重要' });
  await join();
  const local = { ...localStorage };
  await resetStorage();
  Object.entries(local).forEach(([k, v]) => localStorage.setItem(k, v));
  await loadAll();
  expect(titles()).toEqual([]);
  await syncNow();
  expect(titles()).toEqual(['重要']);
});
