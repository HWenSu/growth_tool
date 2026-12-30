import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '@/app/App';
import { receiveShare } from '@/app/share';
import { captureText } from '@/core/services/ideas';
import { addTask, setTaskDone, setDueDate } from '@/core/services/tasks';
import { loadAll, useArticles, useCards, useHabits, useIdeas, useProjects, useTags, useTasks } from '@/core/store';
import { useSync } from '@/core/sync/config';
import { connect, syncNow } from '@/core/sync/engine';
import { createFakeGas } from './fakeGas';

vi.mock('@/core/images', async (original) => ({
  ...(await original<object>()), readAllImages: async () => [], writeImages: async () => {}, deleteImages: async () => {}, readImageRefs: async () => [],
}));
vi.mock('@/core/backup/snapshots', () => ({ saveSnapshot: async () => {}, listSnapshots: async () => [], readSnapshot: async () => undefined }));

let gas: ReturnType<typeof createFakeGas>;
let clock: number;
beforeEach(async () => {
  clock = Date.parse('2026-12-30T02:00:00Z'); // 台灣週三上午 10 點
  vi.useFakeTimers({ toFake: ['Date'], now: clock });
  localStorage.clear();
  gas = createFakeGas();
  gas.setup();
  useSync.setState({ config: null, error: null, needsAttention: false, lastSyncedAt: null, phase: 'idle' });
  vi.stubGlobal('fetch', async (_: string, init: { body: string }) => new Response(gas.post(init.body)));
  window.scrollTo = vi.fn(() => Promise.resolve()) as never;
  await loadAll();
});
afterEach(() => {
  cleanup();
  history.replaceState(null, '', '/');
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
const tick = () => vi.setSystemTime((clock += 1000));
const join = () => connect('https://script.google.com/macros/s/AKfy_test/exec', gas.key());
const articles = () => useArticles.getState().items;
const ideas = () => useIdeas.getState().items;

describe('分享進來', () => {
  const share = (params: Record<string, string>) => {
    history.replaceState(null, '', `/?${new URLSearchParams(params)}#/tasks`);
    return receiveShare();
  };
  it('網址收進待讀，不論放在哪個欄位；重新整理不會再存一次', async () => {
    await share({ title: '好文章', text: 'https://a.com/1?utm_source=x' });
    expect(articles()[0]).toMatchObject({ title: '好文章', url: 'https://a.com/1' });
    expect(location.search).toBe('');
    expect(location.hash).toBe('#/articles');
    await receiveShare();
    await share({ text: '另一篇 https://b.com/2' });
    await share({ url: 'https://c.com/3' });
    await share({ title: '重複', url: 'https://a.com/1' });
    expect(articles().map((a) => a.title)).toEqual(['好文章', '另一篇', 'c.com/3']);
  });
  it('純文字存到收件匣，標籤會被取出', async () => {
    await share({ text: '一段話\n第二行 #靈感' });
    expect(ideas()[0]).toMatchObject({ content: '一段話\n第二行', status: 'inbox' });
    expect(ideas()[0]!.tagIds).toEqual([useTags.getState().items[0]!.id]);
  });
  it('只有標籤時保留原文', async () => {
    expect((await captureText('#只有標籤')).content).toBe('#只有標籤');
  });
});

it('快速記錄會先顯示要加上的標籤', async () => {
  window.location.hash = '#/';
  render(<App />);
  fireEvent.click(screen.getAllByRole('button', { name: /快速記錄/ })[0]!);
  fireEvent.change(screen.getByLabelText('想法內容'), { target: { value: '配色想法 #設計' } });
  expect(screen.getByText('會加上標籤 #設計')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: '儲存' }));
  await waitFor(() => expect(ideas()[0]?.content).toBe('配色想法'));
});

describe('試算表程式', () => {
  const capture = (body: object) => JSON.parse(gas.post(JSON.stringify({ key: gas.key(), action: 'capture', ...body })));

  it('捷徑存進來的內容，同步後會出現在裝置上', async () => {
    await addTask({ title: '原有的' });
    await join();
    tick();
    expect(capture({ text: '好文章 https://a.com/1' })).toEqual({ ok: true, message: '已收藏到待讀' });
    expect(capture({ text: '=一個想法' })).toEqual({ ok: true, message: '已存到收件匣' });
    expect(capture({ text: ' ' }).ok).toBe(false);
    expect(capture({ text: 'x', key: '錯的' }).error).toBe('unauthorized');
    await syncNow();
    expect(articles()[0]).toMatchObject({ title: '好文章', url: 'https://a.com/1', status: 'unread' });
    expect(ideas()[0]).toMatchObject({ content: '=一個想法', status: 'inbox' });
    tick();
    await useIdeas.getState().update(ideas()[0]!.id, { content: '改過' });
    await syncNow();
    expect(gas.sheets[1]!.cells.filter((r) => r?.[1] === 'ideas')).toHaveLength(1);
  });

  it('每日摘要列出今天要處理的事；沒有事就不寄；重複開啟只有一個排程', async () => {
    gas.enableDailyEmail();
    gas.enableDailyEmail();
    expect(gas.triggers()).toEqual(['sendDailyEmail']);
    expect(gas.mails).toHaveLength(0);

    await addTask({ title: '逾期 <b>', dueDate: '2026-12-28' });
    await addTask({ title: '今天的', dueDate: '2026-12-30' });
    await addTask({ title: '明天的', dueDate: '2026-12-31' });
    await setTaskDone((await addTask({ title: '做完的', dueDate: '2026-12-30' })).id, true);
    await useTasks.getState().remove((await addTask({ title: '刪掉的', dueDate: '2026-12-30' })).id);
    await useProjects.getState().add({
      title: '官網', status: 'active', milestones: [{ id: 'm', title: '上線', dueDate: '2027-01-05', done: false }, { id: 'n', title: '很久以後', dueDate: '2027-03-05', done: false }],
    });
    await useHabits.getState().add({ title: '運動', frequency: { type: 'weekdays', days: [3] } });
    await useHabits.getState().add({ title: '週日採買', frequency: { type: 'weekdays', days: [7] } });
    await useCards.getState().add({ front: 'hola' });
    await join();
    gas.sendDailyEmail();
    expect(gas.mails[0]).toMatchObject({ to: 'me@example.com', subject: '今天的安排 12/30' });
    expect(gas.mails[0]!.body).toBe(
      '已逾期\n- 逾期 <b>（12/28）\n\n今天到期\n- 今天的\n\n一週內的里程碑\n- 官網：上線（1/5）\n\n今天的習慣\n- 運動\n\n其他\n- 語言卡片 1 張要複習',
    );
    expect(gas.mails[0]!.htmlBody).toContain('逾期 &lt;b&gt;');
    gas.disableDailyEmail();
    expect(gas.triggers()).toEqual([]);
  });

  it('日曆只更動有變化的活動，不碰使用者自己加的', async () => {
    const a = await addTask({ title: 'A', dueDate: '2026-12-31' });
    const b = await addTask({ title: 'B', dueDate: '2027-01-02' });
    await addTask({ title: '太久以前', dueDate: '2025-01-01' });
    await addTask({ title: '沒有日期' });
    await join();
    gas.enableCalendar();
    const shown = () => gas.events.map((e) => `${e.title} ${e.date.getMonth() + 1}/${e.date.getDate()}`).sort();
    expect(shown()).toEqual(['A 12/31', 'B 1/2']);
    gas.events.push({ title: '自己加的', date: new Date(2027, 0, 3), tags: new Map() });
    const writes = gas.eventWrites();
    gas.updateCalendar();
    expect(gas.eventWrites()).toBe(writes);

    tick();
    await setTaskDone(a.id, true);
    await setDueDate(b, '2027-01-09');
    await syncNow();
    gas.updateCalendar();
    expect(shown()).toEqual(['B 1/9', '自己加的 1/3']);
    gas.disableCalendar();
    expect(gas.triggers()).toEqual([]);
  });
});
