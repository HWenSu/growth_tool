import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '@/app/App';
import { parseBackup, restoreBackup } from '@/core/backup';
import { ensureTag } from '@/core/services/tags';
import { addTable } from '@/core/services/tables';
import { setHabitDone } from '@/core/services/habits';
import { addTask } from '@/core/services/tasks';
import { loadAll, useAttachments, useHabits, useLinks, useProjects, useTableRows, useTables, useTags, useTasks } from '@/core/store';
import { useSync } from '@/core/sync/config';
import { connect, syncNow } from '@/core/sync/engine';
import { createFakeGas } from './fakeGas';

vi.mock('@/core/images', async (original) => ({
  ...(await original<object>()), readAllImages: async () => [], writeImages: async () => {}, deleteImages: async () => {}, readImageRefs: async () => [], readImage: async () => undefined,
}));
vi.mock('@/core/backup/snapshots', () => ({ saveSnapshot: async () => {}, listSnapshots: async () => [], readSnapshot: async () => undefined }));

beforeEach(async () => {
  useSync.setState({ config: null, error: null, needsAttention: false, lastSyncedAt: null, phase: 'idle' });
  window.scrollTo = vi.fn(() => Promise.resolve()) as never;
  await loadAll();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
const open = (path: string) => {
  window.location.hash = `#${path}`;
  render(<App />);
};
const titles = () => useTasks.getState().items.map((t) => t.title).sort();
const button = (name: string | RegExp) => screen.findByRole('button', { name });

describe('最近刪除', () => {
  it('列出刪除的內容，還原後標籤與專案都接回來，並可以前往查看', async () => {
    const tag = await ensureTag('設計');
    const project = await useProjects.getState().add({ title: '官網改版' });
    const task = await addTask({ title: '畫線框', projectId: project.id, tagIds: [tag.id], noteHtml: '<p>首頁三個版本</p>' });
    await useTasks.getState().remove(task.id);
    open('/trash');
    expect(await screen.findByText('首頁三個版本')).toBeTruthy();
    fireEvent.click(await button('還原「畫線框」'));
    expect(await screen.findByText('沒有刪除過的內容。')).toBeTruthy();
    expect(useTasks.getState().items[0]).toMatchObject({ projectId: project.id, tagIds: [tag.id], deletedAt: null });
    fireEvent.click(await button('查看'));
    expect(within(await screen.findByRole('dialog')).getByLabelText<HTMLInputElement>('標題').value).toBe('畫線框');
  });

  it('一起刪除的可以全部還原，也可以只還原一筆', async () => {
    const list = await useTasks.getState().addMany(['甲', '乙', '丙'].map((title) => ({ title })));
    await useTasks.getState().removeMany(list.map((t) => t.id));
    open('/trash');
    expect(await screen.findByText('一起刪除的 3 筆待辦')).toBeTruthy();
    fireEvent.click(await button('還原「乙」'));
    expect(await screen.findByText('一起刪除的 2 筆待辦')).toBeTruthy();
    expect(titles()).toEqual(['乙']);
    fireEvent.click(await button('全部還原'));
    await waitFor(() => expect(titles()).toEqual(['丙', '乙', '甲'].sort()));
  });

  it('可以搜尋與依種類篩選', async () => {
    const task = await addTask({ title: '報價單' });
    const project = await useProjects.getState().add({ title: '品牌手冊' });
    await useTasks.getState().remove(task.id);
    await useProjects.getState().remove(project.id);
    open('/trash');
    fireEvent.click(await button(/^專案/));
    expect(screen.queryByText('報價單')).toBeNull();
    fireEvent.click(await button(/^全部/));
    fireEvent.change(screen.getByLabelText('搜尋刪除的內容'), { target: { value: '報價' } });
    await waitFor(() => expect(screen.queryByText('品牌手冊')).toBeNull());
    expect(screen.getByText('報價單')).toBeTruthy();
  });

  it('自動產生的不列出：關聯、取消打卡、已有同名的標籤、所屬已刪除的表格列與過期圖片', async () => {
    const habit = await useHabits.getState().add({ title: '讀書' });
    await setHabitDone(habit.id, '2026-12-01', true);
    await setHabitDone(habit.id, '2026-12-01', false);
    const link = await useLinks.getState().add({ fromType: 'idea', fromId: 'a', toType: 'task', toId: 'b' });
    await useLinks.getState().remove(link.id);
    const old = await useTags.getState().add({ name: 'UI' });
    await useTags.getState().remove(old.id);
    await useTags.getState().add({ name: 'ui' });

    const table = await addTable('訂閱');
    const row = await useTableRows.getState().add({ tableId: table.id, cells: { [table.columns[0]!.id]: 'Figma' } });
    await useTableRows.getState().remove(row.id);
    const task = await addTask({ title: '視覺' });
    const image = (name: string) => useAttachments.getState().add({ ownerType: 'task', ownerId: task.id, name, mimeType: 'image/png', storage: 'local', ref: name });
    const [a, b] = [await image('舊.png'), await image('新.png')];
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() - 40 * 86_400_000 });
    await useAttachments.getState().remove(a.id);
    vi.useRealTimers();
    await useAttachments.getState().remove(b.id);

    open('/trash');
    expect(await screen.findByText('附在「視覺」')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: /^還原「/ }).map((x) => x.getAttribute('aria-label'))).toEqual(['還原「新.png」', '還原「Figma」']);
    await useTables.getState().remove(table.id);
    await screen.findByRole('button', { name: '還原「訂閱」' });
    expect(screen.queryByRole('button', { name: '還原「Figma」' })).toBeNull();
  });
});

describe('每週自動備份', () => {
  let gas: ReturnType<typeof createFakeGas>;
  beforeEach(() => {
    gas = createFakeGas();
    gas.setup();
    vi.stubGlobal('fetch', async (_: string, init: { body: string }) => new Response(gas.post(init.body)));
  });
  const join = () => connect('https://script.google.com/macros/s/AKfy_test/exec', gas.key());

  it('從設定頁開啟、立即備份與關閉；備份檔可以直接匯入還原', async () => {
    const task = await addTask({ title: '重要' });
    const gone = await addTask({ title: '刪掉的' });
    await useTasks.getState().remove(gone.id);
    await join();
    open('/settings');
    fireEvent.click(await button('開啟每週備份'));
    expect(await screen.findByText(/^已開啟，上次備份：/)).toBeTruthy();
    expect(gas.triggers()).toEqual(['saveWeeklyBackup']);
    expect(screen.getByRole('link', { name: '打開備份資料夾' })).toBeTruthy();

    await useTasks.getState().update(task.id, { title: '被改壞了' });
    const backup = parseBackup(gas.backups()[0]!.content);
    await restoreBackup(backup);
    expect(titles()).toEqual(['重要']);
    await useTasks.getState().restore(gone.id);
    expect(titles()).toEqual(['刪掉的', '重要']);

    fireEvent.click(await button('關閉'));
    expect(await screen.findByText(/^還沒開啟，上次備份：/)).toBeTruthy();
    expect(gas.triggers()).toEqual([]);
    expect(gas.backups()).toHaveLength(1);
  });

  it('保留最近 8 份，同一天只留一份，不動資料夾裡的其他檔案', async () => {
    await addTask({ title: 'A' });
    await join();
    gas.addBackupFile('我的筆記.json');
    gas.addBackupFile('成長OS備份 2020-01-01（自己留的）.json');
    vi.useFakeTimers({ toFake: ['Date'] });
    for (let week = 0; week < 11; week++) {
      vi.setSystemTime(new Date(Date.UTC(2027, 0, 3 + week * 7)));
      gas.saveWeeklyBackup();
      gas.saveWeeklyBackup();
    }
    const names = gas.backups().map((f) => f.name);
    expect(names).toHaveLength(10);
    expect(names).toContain('我的筆記.json');
    expect(names).toContain('成長OS備份 2020-01-01（自己留的）.json');
    expect(names.slice(2)[0]).toBe('成長OS備份 2027-01-24.json');
    expect(names.at(-1)).toBe('成長OS備份 2027-03-14.json');
  });

  it('沒有資料時不備份也不開啟，之前的備份留著', async () => {
    await join();
    gas.addBackupFile('成長OS備份 2026-01-01.json');
    open('/settings');
    fireEvent.click(await button('開啟每週備份'));
    expect((await screen.findByRole('alert')).textContent).toContain('沒有可以備份的資料');
    expect(gas.triggers()).toEqual([]);
    expect(gas.backups()).toHaveLength(1);
  });

  it('太久沒有備份時提醒；程式太舊時說明，同步不受影響', async () => {
    await addTask({ title: 'A' });
    await join();
    gas.post(JSON.stringify({ key: gas.key(), action: 'weeklyBackup', command: 'on' }));
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 12 * 86_400_000 });
    open('/settings');
    expect(await screen.findByText(/已經超過一週沒有新的備份/)).toBeTruthy();
    cleanup();
    const post = gas.post;
    gas.post = (body) => (body.includes('"weeklyBackup"') ? '{"ok":false,"error":"unknown_action"}' : post(body));
    open('/settings');
    expect((await screen.findByRole('alert')).textContent).toContain('程式版本太舊');
    await syncNow();
    expect(useSync.getState().error).toBeNull();
  });

  it('沒有連接同步時說明需要先連接', async () => {
    open('/settings');
    expect(screen.getByText(/連接同步後，可以每週自動存一份/)).toBeTruthy();
  });
});
