import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { App } from '@/app/App';
import { draftCase, findCase, mergeCase, saveCase, toMarkdown } from '@/core/services/caseStudies';
import { relatedItems } from '@/core/services/related';
import { doneIn, reviewToWrite, saveReview } from '@/core/services/reviewNotes';
import { memoriesOf } from '@/core/services/revisit';
import type { SearchItem } from '@/core/services/search';
import { addTask, setTaskDone } from '@/core/services/tasks';
import {
  loadAll, useArticles, useBooks, useCaseStudies, useCourses, useFocusSessions, useGoals, useIdeas, useProjects, useQa, useReviews, useTags, useTasks,
} from '@/core/store';

const at = (time: string) => vi.setSystemTime(new Date(time));
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-30T10:00:00') });
  localStorage.clear();
  await loadAll();
  window.scrollTo = vi.fn(() => Promise.resolve()) as never;
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
const open = (path: string) => {
  window.location.hash = `#${path}`;
  render(<App />);
};
const reviews = () => useReviews.getState().items;

it('依時間提醒寫回顧，期間長的優先，寫過就不再提醒', async () => {
  const due = (day: string) => reviewToWrite(reviews(), day)?.label;
  expect(due('2026-12-30')).toBe('2026 年');
  expect(due('2027-01-02')).toBe('2026 年');
  await saveReview('year', '2026', { good: '開始用系統' });
  expect(due('2026-12-30')).toBe('2026 年 12 月');
  await saveReview('month', '2026-12', { next: '早睡' });
  expect(due('2026-12-30')).toBeUndefined();
  expect(due('2027-01-03')).toBe('本週'); // 週日
  expect(due('2027-01-04')).toBe('上週'); // 週一
  expect(due('2027-01-13')).toBeUndefined();
});

it('同一段期間只有一篇，清空後會再提醒', async () => {
  await Promise.all([saveReview('year', '2026', { good: 'a' }), saveReview('year', '2026', { next: 'b' })]);
  expect(reviews()).toHaveLength(1);
  expect(reviews()[0]).toMatchObject({ id: 'review_2026', good: 'a', next: 'b' });
  await saveReview('year', '2026', { good: ' ', next: '' });
  expect(reviewToWrite(reviews(), '2026-12-30')?.label).toBe('2026 年');
});

it('列出期間內完成的事', async () => {
  const task = await addTask({ title: '交報價' });
  await setTaskDone(task.id, true);
  await addTask({ title: '還沒做' });
  await useBooks.getState().add({ title: '原子習慣', status: 'done', finishedOn: '2026-12-02' });
  await useGoals.getState().add({ title: '出書', period: 'year', periodKey: '2026', status: 'done' });
  const sources = {
    tasks: useTasks.getState().items, projects: [], goals: useGoals.getState().items, books: useBooks.getState().items, courses: useCourses.getState().items,
  };
  expect(doneIn(sources, 'year', '2026').map((d) => d.title)).toEqual(['出書', '原子習慣', '交報價']);
  expect(doneIn(sources, 'week', '2026-W53').map((d) => d.title)).toEqual(['交報價']);
});

it('畫面：從今日頁提醒進入年度回顧，邊寫邊存，下一年會看到上次想調整的事', async () => {
  await setTaskDone((await addTask({ title: '交報價' })).id, true);
  open('/');
  fireEvent.click(screen.getByRole('link', { name: '寫下 2026 年的回顧' }));
  fireEvent.change(await screen.findByLabelText('接下來要調整什麼'), { target: { value: '每天早睡' } });
  await waitFor(() => expect(reviews()[0]?.next).toBe('每天早睡'));
  expect(screen.getByText('這一年完成了 1 件待辦').closest('details')!.open).toBe(true); // 開始寫之後不會自己收合
  cleanup();
  at('2027-06-01T10:00:00');
  open('/plan?year=2027');
  expect(screen.getByText('每天早睡')).toBeTruthy();
  cleanup();
  open('/plan?year=2028');
  expect(screen.queryByText('回顧筆記')).toBeNull(); // 還沒到的期間不用寫
});

it('重溫只拿一週以前的內容，同一天固定，可以換一則', async () => {
  await useIdeas.getState().add({ content: '舊靈感', status: 'kept' });
  await useIdeas.getState().add({ content: '還在收件匣' });
  await useQa.getState().add({ question: '問題', answerHtml: '<p>解法</p>' });
  await useQa.getState().add({ question: '還沒解答' });
  at('2027-01-10T10:00:00');
  await useIdeas.getState().add({ content: '新靈感', status: 'kept' });
  const get = (day: string) =>
    memoriesOf({ books: [], articles: useArticles.getState().items, qa: useQa.getState().items, ideas: useIdeas.getState().items, reviews: [] }, day).map((m) => m.text);
  expect(get('2027-01-10').sort()).toEqual(['舊靈感', '解法']);
  expect(get('2027-01-10')).toEqual(get('2027-01-10'));
  open('/');
  const shown = () => (screen.queryByText('舊靈感') ? '舊靈感' : '解法');
  const before = shown();
  fireEvent.click(screen.getByRole('button', { name: '換一則' }));
  expect(shown()).not.toBe(before);
});

it('相關內容依共同標籤排序，少見的標籤優先', () => {
  const item = (id: string, tagIds: string[], type: SearchItem['type'] = 'article'): SearchItem => ({
    id, tagIds, type, title: id, body: '', info: '', updatedAt: '', to: `/${id}`,
  });
  const items = [item('self', ['設計', '字體']), item('a', ['設計']), item('b', ['設計', '字體']), item('c', ['字體']), item('e', ['設計']), item('d', ['其他']), item('t', ['設計'], 'task')];
  expect(relatedItems(items, items[0]!, 5).map((i) => i.id)).toEqual(['b', 'c', 'a', 'e']);
  expect(relatedItems(items, { id: 'x', tagIds: [] }, 5)).toEqual([]);
});

it('文章詳情會列出標籤相同的書', async () => {
  const tag = await useTags.getState().add({ name: '設計' });
  const article = await useArticles.getState().add({ title: '文章', tagIds: [tag.id] });
  await useBooks.getState().add({ title: '設計的心理學', tagIds: [tag.id] });
  open(`/articles?open=${article.id}`);
  const drawer = within(await screen.findByRole('dialog'));
  expect(drawer.getByRole('link', { name: /設計的心理學/ }).getAttribute('href')).toContain('/books?open=');
});

it('案例草稿帶入專案紀錄，改過的段落保留，可以改回自動內容', async () => {
  const project = await useProjects.getState().add({
    title: '官網改版', noteHtml: '<p>轉換率太低</p>',
    milestones: [{ id: 'm', title: '完成訪談', dueDate: null, done: true, doneOn: '2026-12-01' }, { id: 'n', title: '上線', dueDate: null, done: false }],
  });
  await setTaskDone((await addTask({ title: '畫線框', projectId: project.id })).id, true);
  await useFocusSessions.getState().add({
    projectId: project.id, startedAt: '2026-12-10T02:00:00Z', endedAt: '2026-12-10T03:30:00Z', focusedSeconds: 5400, result: 'completed',
  });
  const content = () =>
    mergeCase(draftCase(project, useTasks.getState().items, useFocusSessions.getState().items), findCase(useCaseStudies.getState().items, project.id));
  expect(content()).toMatchObject({
    background: '轉換率太低', process: '- 2026/12/01 完成訪談\n\n主要工作：\n- 畫線框',
    outcome: '- 期間：2026/12/01 – 2026/12/30\n- 投入時間：1 小時 30 分鐘\n- 達成 1 個里程碑\n- 完成 1 項工作',
  });
  await saveCase(project.id, 'outcome', '轉換率提升');
  await saveCase(project.id, 'role', '');
  expect(toMarkdown('官網改版', content())).toBe(
    '# 官網改版\n\n## 背景與問題\n\n轉換率太低\n\n## 過程\n\n- 2026/12/01 完成訪談\n\n主要工作：\n- 畫線框\n\n## 成果\n\n轉換率提升\n',
  );
  open(`/projects?open=${project.id}`);
  fireEvent.click(await screen.findByRole('button', { name: '整理成案例' }));
  expect(screen.getByLabelText<HTMLTextAreaElement>('成果').value).toBe('轉換率提升');
  fireEvent.click(screen.getByRole('button', { name: '重新帶入專案內容' }));
  await waitFor(() => expect(screen.getByLabelText<HTMLTextAreaElement>('成果').value).toContain('投入時間'));
});
