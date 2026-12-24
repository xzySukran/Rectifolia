import { useEffect, useRef, type ComponentProps } from 'react';
import type { Mode } from '../engine/clean';
import { engine } from '../engine/client';
import type { Page } from '../types';

type Props = {
  page: Page;
  max: number;
  mode?: Mode;
  onDrawn?: (width: number, height: number) => void;
} & ComponentProps<'canvas'>;

/** Kanvas hasil pindai. Saat nilai berubah cepat, hanya permintaan terakhir yang digambar. */
export function PageCanvas({ page, max, mode = page.mode, onDrawn, ...rest }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const wanted = useRef<Page>(undefined);
  const busy = useRef(false);
  const { quad, turn, skew, bend, bright, rotate } = page;

  useEffect(() => {
    wanted.current = { ...page, mode };
    if (busy.current) return;
    busy.current = true;
    (async () => {
      while (wanted.current) {
        const next = wanted.current;
        wanted.current = undefined;
        const bitmap = await engine.render(next, max);
        const { width, height } = bitmap;
        const canvas = ref.current;
        if (!canvas) return bitmap.close();
        Object.assign(canvas, { width, height });
        canvas.getContext('bitmaprenderer')!.transferFromImageBitmap(bitmap);
        onDrawn?.(width, height);
      }
    })()
      .catch(console.error)
      .finally(() => (busy.current = false));
  }, [page.id, quad, turn, skew, bend, bright, rotate, mode, max]);

  return <canvas ref={ref} {...rest} />;
}
