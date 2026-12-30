import { useState, type ReactNode } from 'react';

const PAGE = 50;

/**
 * 長清單先顯示前 50 筆，累積上千筆時畫面仍然順暢。
 * resetKey 是目前的檢視與篩選條件，改變時從頭顯示，換回來則維持剛才展開的筆數。
 */
export function useShowMore<T>(items: T[], resetKey: string, unit = '筆'): { visible: T[]; more: ReactNode } {
  const [state, setState] = useState({ key: resetKey, limit: PAGE });
  const limit = state.key === resetKey ? state.limit : PAGE;
  const rest = items.length - limit;
  return {
    visible: rest > 0 ? items.slice(0, limit) : items,
    more: rest > 0 && (
      <button type="button" onClick={() => setState({ key: resetKey, limit: limit + PAGE })} className="mt-2 min-h-11 text-sm text-accent">
        再顯示 {Math.min(PAGE, rest)} {unit}，共 {items.length} {unit}
      </button>
    ),
  };
}
