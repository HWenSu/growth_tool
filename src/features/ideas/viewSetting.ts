import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/** 靈感用清單還是圖庫看，只記在這台裝置 */
export const useIdeaView = create<{ view: 'list' | 'gallery' }>()(
  persist((): { view: 'list' | 'gallery' } => ({ view: 'list' }), { name: 'growth-os:ideaView' }),
);
