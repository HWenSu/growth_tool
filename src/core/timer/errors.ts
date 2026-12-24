import { create } from 'zustand';

/** 專注紀錄寫入失敗的訊息，會顯示在計時畫面 */
export const useTimerError = create<{ message: string | null }>(() => ({ message: null }));
export const showError = (message: string | null) => useTimerError.setState({ message });
