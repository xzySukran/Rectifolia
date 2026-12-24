import type { Mode } from './engine/clean';
import type { Geometry } from './engine/geometry';

export type Source = { id: string; blob: Blob; width: number; height: number };
export type Look = { mode: Mode; bright: number; rotate: number };
export type Page = Source & Geometry & Look;

/** Satu slot di daftar halaman. `page` kosong selama foto masih dipindai. */
export type Item = { id: string; url: string; page?: Page };

export const FILTERS: { mode: Mode; label: string }[] = [
  { mode: 'document', label: 'Dokumen' },
  { mode: 'color', label: 'Warna' },
  { mode: 'light', label: 'Cerahkan' },
  { mode: 'gray', label: 'Abu-abu' },
  { mode: 'mono', label: 'Hitam putih' },
  { mode: 'original', label: 'Asli' },
];

type Capabilities = {
  downloads: { save(file: { filename: string; data: Blob }): Promise<unknown> };
  sample: {
    (prompt: string, options: { images: Blob[] }): Promise<{ text: string; truncated: boolean }>;
    limits(): Promise<{ images?: boolean }>;
  };
};

declare global {
  interface Window {
    /** Hanya ada saat aplikasi dibuka sebagai artifact di claude.ai. */
    claude?: { use<K extends keyof Capabilities>(name: K): Promise<Capabilities[K] | null> };
  }
}
