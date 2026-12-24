import { animate, motion, useMotionValue, useReducedMotion, useTransform } from 'motion/react';
import { useEffect, useEffectEvent, useState } from 'react';
import { homography, invert, type Point, type Quad } from '../engine/geometry';
import { contain, useBox } from '../hooks/useBox';
import type { Item } from '../types';
import { PageCanvas } from './PageCanvas';

type Box = ReturnType<typeof contain>;
const cornersOf = ({ x, y, width, height }: Box): Quad => [
  [x, y],
  [x + width, y],
  [x + width, y + height],
  [x, y + height],
];
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** matrix3d yang memindahkan empat titik `from` tepat ke empat titik `to`. */
function matrixBetween(from: Quad, to: Quad) {
  const a = homography(to);
  const b = invert(homography(from));
  const m = [0, 1, 2].flatMap((r) =>
    [0, 1, 2].map((c) => a[r * 3] * b[c] + a[r * 3 + 1] * b[c + 3] + a[r * 3 + 2] * b[c + 6]),
  );
  const [a1, b1, c1, a2, b2, c2, a3, b3, c3] = m.map((v) => v / m[8]);
  return `matrix3d(${[a1, a2, 0, a3, b1, b2, 0, b3, 0, 0, 1, 0, c1, c2, 0, c3].join()})`;
}

/**
 * Panggung satu halaman. Bila foto baru saja diunggah, urutannya: lampu menyapu foto,
 * tepi kertas digambar, foto ditarik lurus, lalu lampu membuka hasil bersihnya.
 */
export function Stage({ item }: { item: Item }) {
  const { page, url } = item;
  const [ref, area] = useBox<HTMLDivElement>();
  const [photo, setPhoto] = useState<{ width: number; height: number }>();
  const [result, setResult] = useState<{ width: number; height: number }>();
  const [broken, setBroken] = useState(false); // foto asli tidak bisa ditampilkan, lewati animasinya
  const [done, setDone] = useState(() => !!page);
  const [started] = useState(() => performance.now());
  const calm = useReducedMotion();

  const outline = useMotionValue(0);
  const pull = useMotionValue(0);
  const wipe = useMotionValue(0);

  const pad = Math.min(32, area.width * 0.05);
  const start = photo && contain(photo.width, photo.height, area, pad);
  const end = result && contain(result.width, result.height, area, pad);

  // Sudut kertas di layar pada saat t: 0 = di foto, 1 = di halaman lurus.
  const cornersAt = (t: number): Quad | undefined => {
    if (!page || !start) return;
    const from = page.quad.map(([x, y]): Point => [start.x + x * start.width, start.y + y * start.height]);
    if (!end) return from as Quad;
    const target = cornersOf(end);
    return from.map(([x, y], i): Point => {
      const [tx, ty] = target[(i + page.turn + page.rotate) % 4];
      return [x + (tx - x) * t, y + (ty - y) * t];
    }) as Quad;
  };
  const transform = useTransform(pull, (t) => {
    const to = cornersAt(t);
    if (!page || !start || !to) return 'none';
    return matrixBetween(page.quad.map(([x, y]): Point => [x * start.width, y * start.height]) as Quad, to);
  });
  const path = useTransform(
    pull,
    (t) =>
      (cornersAt(t)
        ?.map((p, i) => (i ? 'L' : 'M') + p.join(' '))
        .join('') ?? 'M0 0') + 'Z',
  );
  const clipPath = useTransform(
    wipe,
    (t) => `inset(-40px -40px calc(${(1 - t) * 100}% - ${t * 40}px) -40px)`,
  );
  const lamp = useTransform(wipe, (t) => (end ? end.y + end.height * t : 0));
  const lampGlow = useTransform(wipe, [0, 0.03, 0.96, 1], [0, 1, 1, 0]);
  const fade = useTransform(wipe, [0.55, 1], [1, 0]);

  const reveal = useEffectEvent(async () => {
    if (!calm && !broken) {
      await wait(Math.max(0, 900 - (performance.now() - started))); // sapuan pertama selalu terlihat
      await animate(outline, 1, { duration: 0.5, ease: 'easeOut' });
      await animate(pull, 1, { duration: 0.85, ease: [0.65, 0, 0.2, 1] });
      await animate(wipe, 1, { duration: 0.75, ease: [0.4, 0, 0.3, 1] });
    }
    setDone(true);
  });
  const ready = !!page && !!result && (!!photo || broken);
  useEffect(() => {
    if (!ready || done) return;
    reveal();
  }, [ready]);

  return (
    <div ref={ref} className="stage-page">
      {page && (
        <motion.div
          className={done ? 'sheet settled' : 'sheet'}
          style={{
            ...(done ? {} : { clipPath }),
            ...(end && { left: end.x, top: end.y, width: end.width, height: end.height }),
            visibility: end ? 'visible' : 'hidden',
          }}
        >
          <PageCanvas
            page={page}
            max={1300}
            onDrawn={(width, height) => setResult({ width, height })}
            aria-label="Hasil pindai"
            role="img"
          />
        </motion.div>
      )}
      {!done && (
        <motion.div className="scan" style={{ opacity: fade }} exit={{ opacity: 0 }}>
          <motion.img
            src={url}
            alt="Foto yang sedang dipindai"
            onLoad={(e) =>
              setPhoto({ width: e.currentTarget.naturalWidth, height: e.currentTarget.naturalHeight })
            }
            onError={() => setBroken(true)}
            style={
              start &&
              (page && end
                ? { width: start.width, height: start.height, transform, transformOrigin: '0 0' }
                : { width: start.width, height: start.height, left: start.x, top: start.y })
            }
          />
          {start && !ready && (
            <div
              className="sweep"
              style={{ left: start.x, top: start.y, width: start.width, height: start.height }}
            >
              <i className="lamp" />
            </div>
          )}
          {ready && (
            <svg aria-hidden="true">
              <motion.path d={path} style={{ pathLength: outline }} />
            </svg>
          )}
        </motion.div>
      )}
      {!done && end && (
        <motion.i
          className="lamp"
          style={{ top: lamp, left: end.x - 14, width: end.width + 28, opacity: lampGlow }}
        />
      )}
      <span className="sr" role="status">
        {done ? '' : page ? 'Meluruskan halaman' : 'Mencari tepi kertas'}
      </span>
    </div>
  );
}
