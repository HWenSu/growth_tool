import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface TimerSettings {
  focusMinutes: number;
  breakMinutes: number;
  sound: boolean;
}

/** 計時偏好，只存在這台裝置 */
export const useTimerSettings = create<TimerSettings>()(
  persist((): TimerSettings => ({ focusMinutes: 25, breakMinutes: 5, sound: true }), { name: 'growth-os:timerSettings' }),
);
