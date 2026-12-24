import { motion } from 'motion/react';
import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { clamp, isConvex, type Geometry, type Quad } from '../engine/geometry';
import { contain, useBox } from '../hooks/useBox';
import type { Page } from '../types';

export type Edge = Pick<Geometry, 'quad' | 'found'>;
type Props = { page: Page; url: string; edge: Edge; onChange: (edge: Edge) => void };

const HANDLES = [
  'Sudut kiri atas',
  'Sudut kanan atas',
  'Sudut kanan bawah',
  'Sudut kiri bawah',
  'Sisi atas',
  'Sisi kanan',
  'Sisi bawah',
  'Sisi kiri',
];
const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};
const ZOOM = 3;

/** Empat titik sudut dan empat pegangan sisi di atas foto asli. */
export function Cropper({ page, url, edge, onChange }: Props) {
  const [ref, area] = useBox<HTMLDivElement>();
  const [active, setActive] = useState<number>();
  const drag = useRef<{ x: number; y: number; quad: Quad }>(undefined);
  const { quad } = edge;
  const box = contain(page.width, page.height, area, 30);

  const shift = (i: number, from: Quad, dx: number, dy: number) => {
    const corners = i < 4 ? [i] : [i - 4, (i - 3) % 4];
    const next = from.map(([x, y], c) =>
      corners.includes(c) ? [clamp(x + dx, -0.2, 1.2), clamp(y + dy, -0.2, 1.2)] : [x, y],
    ) as Quad;
    if (isConvex(next)) onChange({ quad: next, found: null });
  };
  const down = (i: number) => (e: PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.currentTarget.focus({ preventScroll: true });
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, quad };
    setActive(i);
  };
  const move = (i: number) => (e: PointerEvent) => {
    const d = drag.current;
    if (d) shift(i, d.quad, (e.clientX - d.x) / box.width, (e.clientY - d.y) / box.height);
  };
  const up = () => {
    drag.current = undefined;
    setActive(undefined);
  };
  const key = (i: number) => (e: KeyboardEvent) => {
    const arrow = ARROWS[e.key];
    if (!arrow) return;
    e.preventDefault();
    const step = e.shiftKey ? 0.02 : 0.003;
    shift(i, quad, arrow[0] * step, arrow[1] * step);
  };

  const outline = quad.map(([x, y]) => `${x * 100} ${y * 100}`);
  const lens = active !== undefined && active < 4 ? quad[active] : undefined;

  return (
    <motion.div
      ref={ref}
      className="cropper"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      <motion.div
        className="crop-photo"
        style={{ left: box.x, top: box.y, width: box.width, height: box.height }}
        initial={{ scale: 0.94 }}
        animate={{ scale: 1 }}
        transition={{ type: 'spring', bounce: 0.2, duration: 0.5 }}
      >
        <img src={url} alt="Foto asli" draggable={false} />
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <path className="shade" fillRule="evenodd" d={`M0 0H100V100H0ZM${outline.join('L')}Z`} />
          <motion.path
            className="edge"
            d={`M${outline.join('L')}Z`}
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 0.6 }}
          />
        </svg>
        {HANDLES.map((label, i) => {
          const a = quad[i % 4];
          const b = i < 4 ? a : quad[(i + 1) % 4];
          const angle = Math.atan2((b[1] - a[1]) * page.height, (b[0] - a[0]) * page.width);
          return (
            <motion.button
              key={label}
              type="button"
              className={i < 4 ? 'handle' : 'handle side'}
              aria-label={`${label}, geser dengan tombol panah`}
              style={{ left: `${(a[0] + b[0]) * 50}%`, top: `${(a[1] + b[1]) * 50}%`, rotate: `${angle}rad` }}
              initial={{ scale: 0 }}
              animate={{ scale: active === i ? 1.35 : 1 }}
              transition={{
                type: 'spring',
                bounce: 0.45,
                duration: 0.45,
                delay: active === undefined ? i * 0.03 : 0,
              }}
              onPointerDown={down(i)}
              onPointerMove={move(i)}
              onLostPointerCapture={up}
              onKeyDown={key(i)}
            />
          );
        })}
      </motion.div>
      {lens && (
        <div
          className="lens"
          style={{
            [lens[0] < 0.5 ? 'right' : 'left']: 12,
            [lens[1] < 0.5 ? 'bottom' : 'top']: 12,
            backgroundImage: `url(${url})`,
            backgroundSize: `${box.width * ZOOM}px ${box.height * ZOOM}px`,
            backgroundPosition: `${60 - lens[0] * box.width * ZOOM}px ${60 - lens[1] * box.height * ZOOM}px`,
          }}
        />
      )}
    </motion.div>
  );
}
