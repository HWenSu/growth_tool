import 'fake-indexeddb/auto';
import { afterAll, beforeEach } from 'vitest';
import { hideToast } from '@/ui/toast';
import { resetStorage, settle } from './storage';

// 每個測試都從空的瀏覽器開始
beforeEach(async () => {
  await resetStorage();
  hideToast();
});
afterAll(settle);

// jsdom 若沒有實作 dialog，補上測試需要的最小行為
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
  this.open = true;
};
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
  this.open = false;
};
