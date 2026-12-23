import { createStore, delMany, get, keys, set } from 'idb-keyval';
import { toStorageError } from '@/core/images';
import type { Backup } from './index';

const store = createStore('growth-os-snapshots', 'snapshots');
const KEEP = 3;

/** 匯入前自動保留的備份，只留最近 3 份。key 是建立時間 */
export async function saveSnapshot(backup: Backup): Promise<void> {
  try {
    await set(backup.exportedAt, backup, store);
  } catch (error) {
    throw toStorageError(error);
  }
  await delMany((await listSnapshots()).slice(KEEP), store);
}

/** 由新到舊 */
export const listSnapshots = async () => (await keys<string>(store)).sort().reverse();

export const readSnapshot = (exportedAt: string) => get<Backup>(exportedAt, store);
