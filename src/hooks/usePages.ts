import { useCallback, useEffect, useRef, useState } from 'react';
import { engine } from '../engine/client';
import type { Mode } from '../engine/clean';
import { loadDrafts, saveDrafts } from '../lib/drafts';
import type { Item, Page } from '../types';

const PHOTO = /\.(jpe?g|png|webp|gif|bmp|heic|heif)$/i;

/** createImageBitmap menolak beberapa format (HEIC di Safari) yang masih bisa dibuka <img>. */
async function decode(file: Blob) {
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    const image = new Image();
    image.src = URL.createObjectURL(file);
    try {
      await image.decode();
      return await createImageBitmap(image);
    } finally {
      URL.revokeObjectURL(image.src);
    }
  }
}

// localStorage bisa diblokir di mode privat atau di dalam bingkai.
const preference = (mode?: Mode): Mode => {
  try {
    if (mode) localStorage.setItem('rectifolia-filter', mode);
    return (localStorage.getItem('rectifolia-filter') as Mode | null) ?? 'document';
  } catch {
    return 'document';
  }
};

/** Daftar halaman, antrean pindai, urungkan, dan penyimpanan draf. */
export function usePages(notify: (text: string) => void) {
  const [items, setItems] = useState<Item[]>([]);
  const [currentId, setCurrentId] = useState<string>();
  const [loaded, setLoaded] = useState(false);
  const [removed, setRemoved] = useState<{ items: Item[]; at: number[]; text: string }>();
  const queue = useRef(Promise.resolve());
  const ids = useRef(new Set<string>());

  const scan = useCallback(
    (blobs: Blob[], mode?: Mode) => {
      const batch = blobs.map((blob) => ({ blob, id: crypto.randomUUID(), url: URL.createObjectURL(blob) }));
      batch.forEach(({ id }) => ids.current.add(id));
      setItems((all) => [...all, ...batch.map(({ id, url }) => ({ id, url }))]);
      setCurrentId(batch[0]?.id);
      for (const { blob, id } of batch) {
        queue.current = queue.current.then(async () => {
          if (!ids.current.has(id)) return;
          try {
            const opened = await engine.open(id, await decode(blob));
            const page: Page = { ...opened, mode: mode ?? preference(), bright: 0, rotate: 0 };
            setItems((all) => all.map((item) => (item.id === id ? { ...item, page } : item)));
          } catch (error) {
            console.warn(error);
            ids.current.delete(id);
            setItems((all) => all.filter((item) => item.id !== id));
            notify('Satu file tidak bisa dibuka. Pakai foto JPG, PNG, atau WebP.');
          }
        });
      }
    },
    [notify],
  );

  const add = useCallback(
    (files: Iterable<File>) => {
      const all = [...files];
      const photos = all.filter((f) => f.type.startsWith('image/') || PHOTO.test(f.name));
      if (photos.length < all.length) notify('File selain foto dilewati.');
      if (photos.length) scan(photos);
    },
    [notify, scan],
  );

  const restored = useRef(false);
  useEffect(() => {
    if (restored.current) return;
    restored.current = true;
    loadDrafts().then(({ pages, photos }) => {
      pages.forEach(({ id }) => ids.current.add(id));
      setItems((now) => [
        ...pages.map((page) => ({ id: page.id, url: URL.createObjectURL(page.blob), page })),
        ...now,
      ]);
      setCurrentId((id) => id ?? pages[0]?.id);
      photos.forEach(({ blob, mode }) => scan([blob], mode));
      setLoaded(true);
    });
  }, [scan]);

  useEffect(() => {
    if (!loaded || items.some((item) => !item.page)) return;
    const timer = setTimeout(() => saveDrafts(items.map((item) => item.page!)), 300);
    return () => clearTimeout(timer);
  }, [items, loaded]);

  useEffect(() => {
    if (!removed) return;
    const timer = setTimeout(() => setRemoved(undefined), 7000);
    return () => clearTimeout(timer);
  }, [removed]);

  const index = Math.max(
    0,
    items.findIndex((item) => item.id === currentId),
  );
  const current = items[index] as Item | undefined;

  const remove = (gone: Item[], text: string) => {
    gone.forEach(({ id }) => ids.current.delete(id));
    const rest = items.filter((item) => !gone.includes(item));
    // Halaman yang masih dipindai tidak bisa dikembalikan, jadi tidak ikut disimpan.
    const kept = gone.filter((item) => item.page);
    setItems(rest);
    setCurrentId(rest[Math.min(index, rest.length - 1)]?.id);
    setRemoved(kept.length ? { items: kept, at: kept.map((item) => items.indexOf(item)), text } : undefined);
  };

  return {
    items,
    current,
    index,
    loaded,
    removed,
    add,
    select: setCurrentId,
    reorder: setItems,
    patch: useCallback((id: string, change: Partial<Page>) => {
      if (change.mode) preference(change.mode);
      setItems((all) =>
        all.map((item) =>
          item.id === id && item.page ? { ...item, page: { ...item.page, ...change } } : item,
        ),
      );
    }, []),
    /** Samakan filter dan kecerahan semua halaman dengan halaman ini. */
    spread: ({ mode, bright }: Page) =>
      setItems((all) =>
        all.map((item) => (item.page ? { ...item, page: { ...item.page, mode, bright } } : item)),
      ),
    move: (by: number) => {
      const to = index + by;
      if (to >= 0 && to < items.length) setItems(items.with(index, items[to]).with(to, items[index]));
    },
    removeCurrent: () => current && remove([current], `Halaman ${index + 1} dihapus`),
    clear: () => remove(items, 'Semua halaman dihapus'),
    restore: () => {
      if (!removed) return;
      removed.items.forEach(({ id }) => ids.current.add(id));
      setItems((all) => removed.items.reduce((list, item, i) => list.toSpliced(removed.at[i], 0, item), all));
      setCurrentId(removed.items[0].id);
      setRemoved(undefined);
    },
  };
}
