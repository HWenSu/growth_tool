import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '@/app/App';
import { changeTasks, removeTasks, setTasksDone } from '@/core/services/taskBatch';
import { addTask, setTaskDone } from '@/core/services/tasks';
import { addDesignTemplate, createFromTemplate, dateOf, saveAsTemplate } from '@/core/services/templates';
import { loadAll, useProjects, useTags, useTasks, useTemplates } from '@/core/store';

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-30T10:00:00') }); // 週三
  localStorage.clear();
  await loadAll();
  window.scrollTo = vi.fn(() => Promise.resolve()) as never;
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
const open = (path: string) => {
  window.location.hash = `#${path}`;
  render(<App />);
};
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const tasks = () => useTasks.getState().items;
const byTitle = (title: string) => tasks().find((t) => t.title === title)!;

describe('專案範本', () => {
  it('第 1 天是開始日，週末可以順延到週一', () => {
    expect(dateOf(1, '2026-12-30', true)).toBe('2026-12-30');
    expect(dateOf(4, '2026-12-30', false)).toBe('2027-01-02');
    expect(dateOf(4, '2026-12-30', true)).toBe('2027-01-04');
    expect(dateOf(5, '2026-12-30', true)).toBe('2027-01-04');
    expect(dateOf(null, '2026-12-30', true)).toBeNull();
  });

  it('從專案存成範本再套用，時程相對不變；重複的待辦只留一筆，已完成的也包含', async () => {
    const project = await useProjects.getState().add({
      title: '官網', milestones: [{ id: 'm', title: '上線', dueDate: '2027-01-08', done: true }],
    });
    await setTaskDone((await addTask({ title: '訪談', projectId: project.id, dueDate: '2026-12-28', priority: 'high' })).id, true);
    await setTaskDone(
      (await addTask({ title: '週報', projectId: project.id, dueDate: '2026-12-31', repeat: { every: 'week', interval: 1, day: null } })).id, true,
    );
    await addTask({ title: '不屬於這個專案' });
    const template = await saveAsTemplate(project);
    expect(template.items.map((i) => [i.title, i.day])).toEqual([['上線', 12], ['訪談', 1], ['週報', 4]]);

    const before = tasks().length;
    const undo = await createFromTemplate(template, { title: '新案', start: '2027-02-01', skipWeekend: false });
    const created = useProjects.getState().items.find((p) => p.title === '新案')!;
    expect(created).toMatchObject({ status: 'planned', milestones: [{ title: '上線', dueDate: '2027-02-12', done: false }] });
    const added = tasks().filter((t) => t.projectId === created.id);
    expect(added.map((t) => [t.title, t.dueDate, t.status, t.priority])).toEqual([
      ['訪談', '2027-02-01', 'todo', 'high'], ['週報', '2027-02-04', 'todo', 'none'],
    ]);
    await undo();
    expect(tasks()).toHaveLength(before);
    expect(useProjects.getState().items).toHaveLength(1);
  });

  it('空的專案不能存成範本', async () => {
    const project = await useProjects.getState().add({ title: '空的' });
    await expect(saveAsTemplate(project)).rejects.toThrow('還沒有里程碑或待辦');
  });

  it('畫面：加入設計案範本，填名稱與開始日後建立', async () => {
    open('/projects');
    fireEvent.click(screen.getByRole('link', { name: '從範本建立' }));
    fireEvent.click(await screen.findByRole('button', { name: '加入設計案範本' }));
    const drawer = within(await screen.findByRole('dialog'));
    expect(drawer.getByText('12/30 週三')).toBeTruthy();
    fireEvent.click(drawer.getByRole('button', { name: '建立專案' }));
    expect(drawer.getByRole('alert').textContent).toBe('請輸入專案名稱。');
    fireEvent.change(drawer.getByLabelText('專案名稱'), { target: { value: '咖啡店官網' } });
    fireEvent.change(drawer.getByLabelText('開始日'), { target: { value: '2027-01-04' } });
    fireEvent.click(drawer.getByRole('button', { name: '建立專案' }));
    expect(await screen.findByText('已建立「咖啡店官網」')).toBeTruthy();
    expect(useProjects.getState().items[0]!.milestones).toHaveLength(4);
    expect(tasks()).toHaveLength(12);
    click('復原');
    await waitFor(() => expect(tasks()).toHaveLength(0));
  });

  it('畫面：編輯範本，連續改不同列不會互相蓋掉，移除可以復原', async () => {
    const t = await addDesignTemplate();
    open(`/projects/templates?open=${t.id}`);
    click('編輯範本');
    const items = () => useTemplates.getState().items[0]!.items;
    const days = screen.getAllByLabelText('第幾天');
    fireEvent.change(days[0]!, { target: { value: '5' } });
    fireEvent.change(days[1]!, { target: { value: '0' } });
    fireEvent.change(days[1]!, { target: { value: '' } });
    await waitFor(() => expect(items().filter((i) => i.kind === 'milestone').map((i) => i.day)).toEqual([5, null, 22, 30]));
    click('移除「需求確認」');
    await waitFor(() => expect(items()).toHaveLength(15));
    click('復原');
    await waitFor(() => expect(items()).toHaveLength(16));
    fireEvent.change(screen.getByLabelText('新待辦'), { target: { value: '拍照' } });
    fireEvent.click(screen.getAllByRole('button', { name: '新增' })[2]!);
    await waitFor(() => expect(items().at(-1)).toMatchObject({ title: '拍照', kind: 'task', day: null }));
  });
});

describe('待辦批次操作', () => {
  it('只更改有指定的欄位，可以復原', async () => {
    const add = async (name: string) => (await useTags.getState().add({ name })).id;
    const [work, home] = [await add('工作'), await add('家')];
    const a = await addTask({ title: 'a', tagIds: [home], priority: 'high' });
    const b = await addTask({ title: 'b', dueDate: '2026-12-31', repeat: { every: 'month', interval: 1, day: 31 } });
    const undo = await changeTasks([a, b], { dueDate: '2027-01-05', addTags: [work], removeTags: [home] });
    expect(byTitle('a')).toMatchObject({ dueDate: '2027-01-05', tagIds: [work], priority: 'high', repeat: null });
    expect(byTitle('b')).toMatchObject({ dueDate: '2027-01-05', tagIds: [work], repeat: { day: null } });
    await undo();
    expect(byTitle('a')).toMatchObject({ dueDate: null, tagIds: [home] });
    expect(byTitle('b')).toMatchObject({ dueDate: '2026-12-31', tagIds: [], repeat: { day: 31 } });
    await changeTasks([b], { dueDate: null });
    expect(byTitle('b').repeat).toBeNull();
  });

  it('一次完成：重複的會建立下一次，復原時收回；已完成的不變', async () => {
    const a = await addTask({ title: 'a', status: 'doing' });
    const b = await addTask({ title: 'b', dueDate: '2026-12-30', repeat: { every: 'day', interval: 1, day: null } });
    const c = await addTask({ title: 'c' });
    await setTaskDone(c.id, true);
    const at = byTitle('c').completedAt;
    vi.setSystemTime(new Date('2026-12-30T11:00:00'));
    const undo = await setTasksDone(tasks(), true);
    expect(tasks().filter((t) => t.status === 'done')).toHaveLength(3);
    expect(tasks()).toHaveLength(4);
    expect(byTitle('c').completedAt).toBe(at);
    await undo();
    expect(tasks()).toHaveLength(3);
    expect(tasks().find((t) => t.id === a.id)).toMatchObject({ status: 'doing', completedAt: null });
    expect(tasks().find((t) => t.id === b.id)!.status).toBe('todo');
  });

  it('一次刪除可以復原', async () => {
    const list = [await addTask({ title: 'a' }), await addTask({ title: 'b' })];
    const undo = await removeTasks(list);
    expect(tasks()).toHaveLength(0);
    await undo();
    expect(tasks()).toHaveLength(2);
  });

  it('畫面：篩選後全選，只會改到看得到的', async () => {
    for (const title of ['改 A', '改 B', '別的']) await addTask({ title });
    const project = await useProjects.getState().add({ title: '官網' });
    open('/tasks');
    click('選取多件');
    click('全選 3 件');
    expect(screen.getByText('已選 3 件')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('搜尋待辦'), { target: { value: '改' } });
    expect(screen.getByText('已選 2 件')).toBeTruthy();
    click('更改');
    const drawer = within(await screen.findByRole('dialog'));
    const apply = drawer.getByRole<HTMLButtonElement>('button', { name: '套用到 2 件' });
    expect(apply.disabled).toBe(true);
    fireEvent.change(drawer.getByLabelText('截止日'), { target: { value: '2026-12-31' } });
    fireEvent.change(drawer.getByLabelText('專案'), { target: { value: project.id } });
    fireEvent.click(apply);
    expect(await screen.findByText('已更改 2 件')).toBeTruthy();
    expect(tasks().map((t) => [t.dueDate, t.projectId])).toEqual([['2026-12-31', project.id], ['2026-12-31', project.id], [null, null]]);
    expect(screen.queryByRole('group', { name: '批次操作' })).toBeNull(); // 套用後離開選取模式
  });

  it('畫面：取消勾選與切換範圍', async () => {
    await addTask({ title: 'a' });
    await addTask({ title: 'b' });
    open('/tasks');
    click('選取多件');
    fireEvent.click(screen.getByRole('checkbox', { name: '選取「a」' }));
    fireEvent.click(screen.getByRole('checkbox', { name: '選取「b」' }));
    fireEvent.click(screen.getByRole('checkbox', { name: '選取「b」' }));
    click('完成');
    expect(await screen.findByText('已完成 1 件')).toBeTruthy();
    expect(byTitle('a').status).toBe('done');
    expect(byTitle('b').status).toBe('todo');
  });
});
