export const nextSortOrder = (items: { sortOrder: number }[]) =>
  items.reduce((max, item) => Math.max(max, item.sortOrder), 0) + 1;
