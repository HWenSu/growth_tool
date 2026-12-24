import { useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowUp, Maximize2 } from 'lucide-react';
import { Link, useNavigate } from 'react-router';
import {
  addRow, cellText, matchesFilter, moveRow, rowText, rowTitle, setCell, sortRows, type CellFilter, type Column,
} from '@/core/services/tables';
import { useTableRows, useTables } from '@/core/store';
import type { Table, TableRow } from '@/core/types';
import { matchesQuery } from '@/core/utils/search';
import { Button, inputClass } from '@/ui/Button';
import { Drawer } from '@/ui/Drawer';
import { FilterBar } from '@/ui/FilterBar';
import { DragHandle, Sortable, SortableItem } from '@/ui/Sortable';
import { showToast } from '@/ui/toast';
import { useMediaQuery } from '@/ui/useMediaQuery';
import { useOpenItem } from '@/ui/useOpenItem';
import { CellInput } from './CellInput';
import { PasteImport } from './PasteImport';
import { TableSettings } from './TableSettings';

const PAGE = 100;
const CARD_FIELDS = 5;

export function TableView({ table }: { table: Table }) {
  const allRows = useTableRows((s) => s.items);
  const rows = useMemo(() => allRows.filter((r) => r.tableId === table.id), [allRows, table.id]);
  const wide = useMediaQuery('(min-width: 768px)');
  const navigate = useNavigate();
  const { openId, open, close } = useOpenItem();
  const [settings, setSettings] = useState(false);
  /** 整批貼上的內容；null 代表沒有打開 */
  const [pasting, setPasting] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<CellFilter | null>(null);
  const [limit, setLimit] = useState(PAGE);
  const [error, setError] = useState('');
  const grid = useRef<HTMLDivElement>(null);

  // 只在條件或列數改變時重新排列；編輯途中不動，正在打字的那一列才不會跳走或消失
  const viewKey = JSON.stringify([table.sort, table.columns, query, filter]);
  const rowKey = rows.map((r) => r.id).join();
  const [added, setAdded] = useState<{ key: string; ids: string[] }>({ key: '', ids: [] });
  const ids = useMemo(() => {
    const matched = rows.filter((r) => matchesQuery(rowText(table, r), query) && matchesFilter(table, r, filter));
    return sortRows(matched, table).map((r) => r.id);
    // 刻意不依賴 rows 的內容
  }, [viewKey, rowKey]);
  // 剛新增的空白列不符合篩選條件，但仍要看得到
  const extra = added.key === viewKey ? added.ids.filter((id) => !ids.includes(id)) : [];
  const byId = new Map(rows.map((r) => [r.id, r]));
  const listed = [...ids, ...extra].flatMap((id) => byId.get(id) ?? []);
  const sortColumn = table.columns.find((c) => c.id === table.sort?.columnId);
  const shown = sortColumn ? listed : sortRows(listed, table);
  const visible = shown.slice(0, limit);
  /** 依欄位排序時，位置由內容決定，不能手動調整 */
  const sortable = !sortColumn && visible.length > 1;
  const opened = openId ? byId.get(openId) : undefined;

  const setSort = (sort: Table['sort']) =>
    void useTables.getState().update(table.id, { sort }).then(() => setError(''), (e: Error) => setError(e.message));

  const add = async () => {
    try {
      const row = await addRow(table.id);
      setAdded({ key: viewKey, ids: [...(added.key === viewKey ? added.ids : []), row.id] });
      setLimit(Math.max(limit, shown.length + 1));
      setError('');
      if (wide) setTimeout(() => grid.current?.querySelector<HTMLElement>(`[data-row="${row.id}"] :is(input, select)`)?.focus());
      else open(row.id);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const removeRow = async (row: TableRow) => {
    const { remove, restore } = useTableRows.getState();
    await remove(row.id);
    close();
    showToast(`已刪除「${rowTitle(table, row)}」`, { label: '復原', run: () => restore(row.id) });
  };

  const removeTable = async () => {
    const { remove, restore } = useTables.getState();
    await remove(table.id);
    void navigate('/tables', { replace: true });
    showToast(`已刪除「${table.title}」`, { label: '復原', run: () => restore(table.id) });
  };

  return (
    <div className="max-w-6xl">
      <Link to="/tables" className="-ml-1 inline-flex min-h-11 items-center gap-1 text-sm text-accent">
        <ArrowLeft size={16} aria-hidden />
        全部表格
      </Link>
      <div className="flex items-start justify-between gap-3">
        <h1 className="min-w-0 pt-1 text-2xl font-semibold break-words">{table.title}</h1>
        <Button onClick={() => setSettings(true)}>設定欄位</Button>
      </div>

      {rows.length > 0 && (
        <div className="mt-6 flex flex-wrap items-start gap-3">
          <div className="w-full md:w-80">
            <FilterBar label="搜尋這個表格" query={query} onQueryChange={setQuery} />
          </div>
          <FilterSelect table={table} value={filter} onChange={setFilter} />
          {!wide && <SortSelect table={table} onChange={setSort} />}
        </div>
      )}

      {sortColumn && shown.length > 1 && (
        <p className="mt-3 flex flex-wrap items-center gap-x-3 text-sm text-muted">
          目前依「{sortColumn.name}」排序，不能拖曳。
          <button type="button" onClick={() => setSort(null)} className="min-h-11 text-accent">改用自訂順序</button>
        </p>
      )}
      <Sortable
        ids={visible.map((r) => r.id)}
        titleOf={(id) => { const row = byId.get(id); return row ? rowTitle(table, row) : ''; }}
        onReorder={(next, moved) => moveRow(table.id, next, moved)}
        disabled={!sortable}
      >
        {rows.length === 0 ? (
          <p className="mt-6 text-muted">還沒有內容。先用「設定欄位」決定要記哪些資訊，或直接從試算表貼上。</p>
        ) : shown.length === 0 ? (
          <p className="mt-6 text-muted">沒有符合的內容。</p>
        ) : wide ? (
          <div
            ref={grid}
            // 直接在格子裡貼上多欄內容時，改用整批貼上，不會全部擠進一格
            onPaste={(e) => {
              const text = e.clipboardData.getData('text/plain');
              if (!text.includes('\t')) return;
              e.preventDefault();
              setPasting(text);
            }}
            className="relative mt-4 overflow-x-auto overflow-y-hidden rounded-xl border border-line bg-surface"
          >
            <table className="w-full border-collapse">
              <thead>
                <tr>
                  {/* 放在最前面，欄位很多時不用捲到底才能打開 */}
                  <th className="w-px border-r border-line"><span className="sr-only">操作</span></th>
                  {table.columns.map((c) => (
                    <HeaderCell key={c.id} column={c} sort={table.sort} onSort={setSort} />
                  ))}
                </tr>
              </thead>
              <tbody>
                {visible.map((row, i) => (
                  <SortableItem as="tr" key={row.id} id={row.id} className="border-t border-line">
                    <td className="border-r border-line p-0">
                      <div className="flex">
                        {sortable && <DragHandle title={rowTitle(table, row)} />}
                        <button
                          type="button"
                          onClick={() => open(row.id)}
                          aria-label={`打開 ${rowTitle(table, row)}`}
                          className="flex size-11 items-center justify-center text-muted hover:text-text"
                        >
                          <Maximize2 size={16} aria-hidden />
                        </button>
                      </div>
                    </td>
                    {table.columns.map((c) => (
                      <td key={c.id} className="border-r border-line p-0">
                        <CellInput
                          inline
                          tableId={table.id}
                          column={c}
                          raw={row.cells[c.id]}
                          name={`第 ${i + 1} 列 ${c.name}`}
                          onSave={(value) => setCell(row.id, c.id, value)}
                          onError={setError}
                        />
                      </td>
                    ))}
                  </SortableItem>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <ul className="mt-4 space-y-3">
            {visible.map((row) => (
              <SortableItem key={row.id} id={row.id} className="flex items-start rounded-xl border border-line">
                {sortable && <DragHandle title={rowTitle(table, row)} className="h-12" />}
                <button type="button" onClick={() => open(row.id)} className={`min-h-12 min-w-0 flex-1 py-3 pr-4 text-left ${sortable ? 'pl-1' : 'pl-4'}`}>
                  <RowCard table={table} row={row} />
                </button>
              </SortableItem>
            ))}
          </ul>
        )}
      </Sortable>
      {shown.length > limit && (
        <button type="button" onClick={() => setLimit(limit + PAGE)} className="mt-2 min-h-11 text-sm text-accent">
          再顯示 {Math.min(PAGE, shown.length - limit)} 列，共 {shown.length} 列
        </button>
      )}
      <div className="mt-4 flex flex-wrap gap-3">
        <Button variant={rows.length === 0 ? 'primary' : 'secondary'} onClick={() => void add()}>新增一列</Button>
        <Button onClick={() => setPasting('')}>從試算表貼上</Button>
      </div>
      {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}

      {pasting !== null && (
        <Drawer title="從試算表貼上" onClose={() => setPasting(null)}>
          <PasteImport table={table} isEmpty={rows.length === 0} initialText={pasting} onDone={() => setPasting(null)} />
        </Drawer>
      )}
      {settings && (
        <Drawer title="設定欄位" onClose={() => setSettings(false)}>
          <TableSettings table={table} onDelete={removeTable} />
        </Drawer>
      )}
      {opened && (
        <Drawer title={table.title} onClose={close}>
          <RowDetail key={opened.id} table={table} row={opened} onDelete={() => removeRow(opened)} />
        </Drawer>
      )}
    </div>
  );
}

const MIN_WIDTH: Record<Column['type'], string> = {
  text: 'min-w-56', number: 'min-w-32', date: 'min-w-44', checkbox: 'min-w-24', select: 'min-w-40', link: 'min-w-60',
};

/** 點標題排序：先升冪、再降冪、再回到自訂順序 */
function HeaderCell({ column, sort, onSort }: { column: Column; sort: Table['sort']; onSort: (sort: Table['sort']) => void }) {
  const active = sort?.columnId === column.id;
  const Icon = sort?.desc ? ArrowDown : ArrowUp;
  const next = !active ? { columnId: column.id, desc: false } : !sort.desc ? { columnId: column.id, desc: true } : null;
  return (
    <th
      scope="col"
      aria-sort={active ? (sort.desc ? 'descending' : 'ascending') : undefined}
      className={`border-r border-line p-0 text-left text-sm font-normal text-muted ${MIN_WIDTH[column.type]}`}
    >
      <button type="button" onClick={() => onSort(next)} className="flex min-h-11 w-full items-center gap-1 px-3 text-left hover:text-text">
        <span className="min-w-0 break-words">{column.name}</span>
        {active && <Icon size={14} aria-hidden className="shrink-0 text-accent" />}
      </button>
    </th>
  );
}

function FilterSelect({ table, value, onChange }: { table: Table; value: CellFilter | null; onChange: (filter: CellFilter | null) => void }) {
  const groups = table.columns
    .filter((c) => c.type === 'checkbox' || (c.type === 'select' && c.options.length > 0))
    .map((c) => ({
      column: c,
      choices:
        c.type === 'checkbox'
          ? [{ label: '已勾選', value: true }, { label: '未勾選', value: false }]
          : [...c.options.map((o) => ({ label: o.label, value: o.id })), { label: '未選擇', value: false }],
    }));
  if (groups.length === 0) return null;
  const all = groups.flatMap((g) => g.choices.map((c) => ({ columnId: g.column.id, value: c.value })));
  const index = all.findIndex((f) => f.columnId === value?.columnId && f.value === value.value);
  let at = 0;
  return (
    <select
      aria-label="篩選"
      value={index}
      onChange={(e) => onChange(all[Number(e.target.value)] ?? null)}
      className={`${inputClass} md:w-48`}
    >
      <option value={-1}>篩選：全部</option>
      {groups.map((g) => (
        <optgroup key={g.column.id} label={g.column.name}>
          {g.choices.map((c) => <option key={String(c.value)} value={at++}>{g.column.name}：{c.label}</option>)}
        </optgroup>
      ))}
    </select>
  );
}

function SortSelect({ table, onChange }: { table: Table; onChange: (sort: Table['sort']) => void }) {
  const { sort } = table;
  const valid = table.columns.some((c) => c.id === sort?.columnId);
  return (
    <div className="flex w-full gap-2">
      <select
        aria-label="排序"
        value={valid ? sort!.columnId : ''}
        onChange={(e) => onChange(e.target.value ? { columnId: e.target.value, desc: sort?.desc ?? false } : null)}
        className={`${inputClass} min-w-0 flex-1`}
      >
        <option value="">排序：自訂順序</option>
        {table.columns.map((c) => <option key={c.id} value={c.id}>排序：{c.name}</option>)}
      </select>
      {valid && (
        <Button
          aria-label={sort!.desc ? '目前由大到小，改為由小到大' : '目前由小到大，改為由大到小'}
          className="flex w-11 items-center justify-center px-0"
          onClick={() => onChange({ ...sort!, desc: !sort!.desc })}
        >
          {sort!.desc ? <ArrowDown size={18} aria-hidden /> : <ArrowUp size={18} aria-hidden />}
        </Button>
      )}
    </div>
  );
}

/** 手機的一列：第一欄當標題，其餘列出有內容的欄位 */
function RowCard({ table, row }: { table: Table; row: TableRow }) {
  const title = rowTitle(table, row);
  const filled = table.columns.map((c) => ({ column: c, text: cellText(c, row.cells[c.id]) })).filter((f) => f.text);
  const rest = filled.slice(1);
  return (
    <>
      <span className={`line-clamp-3 break-words ${filled.length === 0 ? 'text-muted' : ''}`}>{title}</span>
      {rest.slice(0, CARD_FIELDS).map(({ column, text }) => (
        <span key={column.id} className="mt-1 flex gap-3 text-sm">
          <span className="w-20 shrink-0 truncate text-muted">{column.name}</span>
          <span className="line-clamp-2 min-w-0 break-words">{column.type === 'checkbox' ? '已勾選' : text}</span>
        </span>
      ))}
      {rest.length > CARD_FIELDS && <span className="mt-1 block text-sm text-muted">還有 {rest.length - CARD_FIELDS} 個欄位</span>}
    </>
  );
}

function RowDetail({ table, row, onDelete }: { table: Table; row: TableRow; onDelete: () => Promise<void> }) {
  const [error, setError] = useState('');
  return (
    <div className="space-y-6">
      {table.columns.map((c) => (
        <div key={c.id}>
          <label htmlFor={`cell-${c.id}`} className="mb-2 block text-sm">{c.name}</label>
          <CellInput
            id={`cell-${c.id}`}
            tableId={table.id}
            column={c}
            raw={row.cells[c.id]}
            onSave={(value) => setCell(row.id, c.id, value)}
            onError={setError}
          />
        </div>
      ))}
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <Button variant="danger" className="-ml-4" onClick={() => void onDelete().catch((e: Error) => setError(e.message))}>
        刪除這一列
      </Button>
    </div>
  );
}
