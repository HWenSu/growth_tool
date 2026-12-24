import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/** 電腦版要看看板還是清單，只記在這台裝置 */
export const useProjectView = create<{ view: 'board' | 'list' }>()(
  persist((): { view: 'board' | 'list' } => ({ view: 'board' }), { name: 'growth-os:projectView' }),
);
