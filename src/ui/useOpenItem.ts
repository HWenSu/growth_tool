import { useLocation, useNavigate, useSearchParams } from 'react-router';

/**
 * 把「目前打開哪一筆」記在網址（?open=ID）。
 * 這樣其他模組可以直接連到某一筆，手機按「返回」也會關閉抽屜而不是離開頁面。
 */
export function useOpenItem() {
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const fromList = (location.state as { fromList?: boolean } | null)?.fromList;

  return {
    openId: params.get('open'),
    open: (id: string) => setParams({ open: id }, { state: { fromList: true } }),
    close: () => (fromList ? navigate(-1) : setParams({}, { replace: true })),
  };
}
