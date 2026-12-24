import { useLocation, useNavigate, useSearchParams } from 'react-router';

/**
 * 把「目前打開哪一筆」記在網址（?open=ID）。
 * 這樣其他模組可以直接連到某一筆，手機按「返回」也會關閉抽屜而不是離開頁面。
 * 從其他頁面連過來時，連結帶上 state={{ canGoBack: true }}，關閉後就會回到原本的地方。
 */
export function useOpenItem() {
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const canGoBack = (location.state as { canGoBack?: boolean } | null)?.canGoBack;

  const withOpen = (id: string | null) => {
    const next = new URLSearchParams(params);
    if (id) next.set('open', id);
    else next.delete('open');
    return next;
  };

  return {
    openId: params.get('open'),
    open: (id: string) => setParams(withOpen(id), { state: { canGoBack: true } }),
    close: () => (canGoBack ? navigate(-1) : setParams(withOpen(null), { replace: true })),
  };
}
