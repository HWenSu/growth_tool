import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { App } from '@/app/App';
import { captureIdea, convertIdea } from '@/core/services/ideas';
import { addQa } from '@/core/services/qa';
import { loadAll, useIdeas, useLinks, useQa } from '@/core/store';

beforeEach(async () => {
  localStorage.clear();
  await loadAll();
  window.scrollTo = vi.fn(() => Promise.resolve()) as never;
});
afterEach(cleanup);
const open = (path = '/qa') => {
  window.location.hash = `#${path}`;
  render(<App />);
};
const items = () => useQa.getState().items;

it('先記問題就好，同樣的問題會提醒', async () => {
  open();
  const field = screen.getByLabelText('遇到的問題');
  fireEvent.change(field, { target: { value: '如何置中一個 div？' } });
  fireEvent.submit(field.closest('form')!);
  await screen.findByRole('button', { name: /^如何置中.*待解答/ });
  await expect(addQa({ question: '如何置中一個div' })).rejects.toThrow('還沒有解法');
  expect(items()).toHaveLength(1);
});

it('寫了解法就算已解答，只剩空白格式不算', async () => {
  await addQa({ question: '甲', answerHtml: '<p>用 grid</p>' });
  await addQa({ question: '乙', answerHtml: '<p> </p>' });
  open();
  fireEvent.click(screen.getByRole('button', { name: /^已解答/ }));
  expect(screen.getByRole('button', { name: /^甲/ })).toBeTruthy();
  expect(screen.queryByRole('button', { name: /^乙/ })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: /^待解答/ }));
  expect(screen.getByRole('button', { name: /^乙/ })).toBeTruthy();
});

it('問題、解法與來源都能搜尋', async () => {
  await addQa({ question: '甲', answerHtml: '<p>用 <strong>place-items</strong></p>', links: [{ title: 'MDN 說明', url: 'https://developer.mozilla.org/grid' }] });
  await addQa({ question: '乙' });
  open();
  for (const query of ['用 place', 'MDN', 'mozilla.org']) {
    fireEvent.change(screen.getByLabelText('搜尋問題與解法'), { target: { value: query } });
    expect(screen.getByRole('button', { name: /^甲/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^乙/ })).toBeNull();
  }
  cleanup();
  open('/search?q=place-items');
  expect(screen.getByRole('link', { name: /甲/ }).getAttribute('href')).toContain(`/qa?open=${items()[0]!.id}`);
});

it('收件匣的靈感存成問答：網址變來源，其餘是問題與解法，可以復原', async () => {
  const idea = await captureIdea('https://a.com/x\n為什麼字會糊？\n因為縮放 <transform>\n參考文章 https://b.com/y');
  open(`/inbox?open=${idea.id}`);
  fireEvent.click(screen.getByRole('button', { name: '存成問答' }));
  await waitFor(() => expect(items()).toHaveLength(1));
  expect(items()[0]).toMatchObject({
    question: '為什麼字會糊？',
    answerHtml: '<p>因為縮放 &lt;transform&gt;</p>',
    links: [{ title: '', url: 'https://a.com/x' }, { title: '參考文章', url: 'https://b.com/y' }],
  });
  await waitFor(() => expect(useIdeas.getState().items[0]!.status).toBe('converted'));
  cleanup();
  open(`/ideas?open=${idea.id}`);
  expect(within(screen.getByRole('dialog')).getByRole('link', { name: /問答.*字會糊/ })).toBeTruthy();

  const single = await captureIdea('怎麼置中？ https://a.com/z');
  await (await convertIdea(single.id, 'qa'))();
  await convertIdea(single.id, 'qa');
  expect(items().at(-1)!.question).toBe('怎麼置中？');
  await useQa.getState().remove(items().at(-1)!.id);
  await useLinks.getState().remove(useLinks.getState().items.at(-1)!.id);

  const other = await captureIdea('另一題');
  const undo = await convertIdea(other.id, 'qa');
  await undo();
  expect(items()).toHaveLength(1);
  expect(useLinks.getState().items).toHaveLength(1);
});
