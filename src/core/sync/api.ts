export interface Change {
  collection: string;
  id: string;
  updatedAt: string;
  deletedAt: string | null;
  title: string;
  json: string;
}

export interface SyncResult {
  storeId: string;
  /** 已寫入試算表的 ID */
  accepted: string[];
  records: { collection: string; id: string; json: string }[];
  cursor: number;
  more: boolean;
}

interface Actions {
  ping: [object, object];
  sync: [{ since: number; changes: Change[] }, SyncResult];
  putImage: [{ ref: string; type: string; base64: string }, object];
  getImage: [{ ref: string }, { found: boolean; type?: string; base64?: string }];
}

/** 訊息可以直接顯示給使用者 */
export class SyncError extends Error {
  constructor(
    message: string,
    /** true：重試也沒用，需要使用者處理 */
    readonly needsUser = false,
  ) {
    super(message);
  }
}

const TIMEOUT_MS = 90_000;

const MESSAGES: Record<string, string> = {
  unauthorized: '同步金鑰不正確，請重新複製金鑰再連線。',
  not_ready: '試算表的程式還沒設定完成，請先在 Apps Script 執行 setup。',
  unknown_action: '試算表的程式版本太舊，請貼上新的程式碼並重新部署。',
};

export async function callApi<A extends keyof Actions>(
  { url, key }: { url: string; key: string },
  action: A,
  body: Actions[A][0],
): Promise<Actions[A][1]> {
  let response: { ok: boolean; error?: string; message?: string };
  try {
    // 不自訂標頭：Apps Script 無法回應瀏覽器的 CORS 預先檢查
    const res = await fetch(url, {
      method: 'POST',
      body: JSON.stringify({ ...body, key, action }),
      credentials: 'omit',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    response = await res.json();
  } catch (error) {
    if (!navigator.onLine) throw new SyncError('目前離線，連上網路後會自動同步。');
    if ((error as Error).name === 'TimeoutError') throw new SyncError('Google 太久沒有回應，稍後會自動重試。');
    throw new SyncError('連不到同步服務。如果一直發生，請確認部署時「誰可以存取」選的是「所有人」。');
  }
  if (!response.ok) {
    const known = MESSAGES[response.error ?? ''];
    if (known) throw new SyncError(known, true);
    throw new SyncError(`試算表回報錯誤，稍後會自動重試。${response.message ?? ''}`);
  }
  return response as Actions[A][1];
}
