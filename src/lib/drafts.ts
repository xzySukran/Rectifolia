import type { Mode } from '../engine/clean';
import type { Page } from '../types';

// Nama basis data lama dipertahankan supaya draf dari versi sebelum React tetap terbuka.
const open = () =>
  new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('pemindai', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('d');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

const run = async <T>(mode: IDBTransactionMode, act: (store: IDBObjectStore) => IDBRequest<T>) => {
  const db = await open();
  return new Promise<T>((resolve, reject) => {
    const request = act(db.transaction('d', mode).objectStore('d'));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }).finally(() => db.close());
};

const OLD_MODES: Record<string, Mode> = {
  asli: 'original',
  dok: 'document',
  bersih: 'document',
  terang: 'light',
  abu: 'gray',
  hp: 'mono',
};

export const saveDrafts = (pages: Page[]) => run('readwrite', (s) => s.put(pages, 'pages')).catch(() => {});

/** Halaman tersimpan. `photos` berisi foto dari versi lama yang perlu dipindai ulang. */
export async function loadDrafts(): Promise<{ pages: Page[]; photos: { blob: Blob; mode: Mode }[] }> {
  const pages = (await run('readonly', (s) => s.get('pages')).catch(() => null)) as Page[] | null;
  if (pages) return { pages, photos: [] };
  const old = ((await run('readonly', (s) => s.get('p')).catch(() => null)) ?? []) as {
    blob: Blob;
    mode: string;
  }[];
  return { pages: [], photos: old.map(({ blob, mode }) => ({ blob, mode: OLD_MODES[mode] ?? 'document' })) };
}
