import { Link, useNavigate, useSearchParams } from 'react-router';
import { addTable, tableSearchText } from '@/core/services/tables';
import { useTableRows, useTables, useTags } from '@/core/store';
import { FilterBar, useListFilter } from '@/ui/FilterBar';
import { QuickAddForm } from '@/ui/QuickAddForm';
import { TagLabels } from '@/ui/TagLabels';
import { TableView } from './TableView';

/** 打開哪個表格記在網址（?table=ID），打開哪一列記在 ?open=ID */
export function TablesPage() {
  const [params] = useSearchParams();
  const tables = useTables((s) => s.items);
  const table = tables.find((t) => t.id === params.get('table'));
  return table ? <TableView key={table.id} table={table} /> : <TableList />;
}

function TableList() {
  const tables = useTables((s) => s.items);
  const rows = useTableRows((s) => s.items);
  const tags = useTags((s) => s.items);
  const navigate = useNavigate();
  const { filtered, bar } = useListFilter(tables, tags, tableSearchText);
  const newestFirst = [...filtered].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const add = async (title: string) => {
    const table = await addTable(title);
    void navigate(`/tables?table=${table.id}`);
  };

  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-semibold">表格</h1>
      <div className="mt-6">
        <QuickAddForm label="新表格名稱" onAdd={add} />
      </div>
      {tables.length === 0 ? (
        <p className="mt-8 text-muted">還沒有表格。適合記有固定欄位的內容，例如求職紀錄、軟體訂閱或設計資源清單。</p>
      ) : (
        <>
          <div className="mt-4">
            <FilterBar label="搜尋表格" {...bar} />
          </div>
          {newestFirst.length === 0 ? (
            <p className="mt-6 text-muted">沒有符合的表格。</p>
          ) : (
            <ul className="mt-4 divide-y divide-line rounded-xl border border-line bg-surface">
              {newestFirst.map((t) => (
                <li key={t.id}>
                  <Link to={`/tables?table=${t.id}`} className="block min-h-12 px-4 py-3">
                    <span className="block break-words">{t.title}</span>
                    <span className="mt-1 flex flex-wrap items-center gap-x-3 text-sm text-muted">
                      <span>{rows.filter((r) => r.tableId === t.id).length} 列</span>
                      <span className="min-w-0 truncate">{t.columns.map((c) => c.name).join('、')}</span>
                      <TagLabels tagIds={t.tagIds} />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
