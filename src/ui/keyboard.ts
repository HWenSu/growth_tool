import type { KeyboardEvent } from 'react';

/** 注音、拼音選字時按的 Enter 不算送出。Safari 需要額外檢查 keyCode 229 */
export const isComposing = (e: KeyboardEvent) => e.nativeEvent.isComposing || e.keyCode === 229;
