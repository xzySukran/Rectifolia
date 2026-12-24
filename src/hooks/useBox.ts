import { useEffect, useRef, useState } from 'react';

/** Ukuran elemen yang selalu mengikuti tata letak. */
export function useBox<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [box, setBox] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const observer = new ResizeObserver(([{ contentRect: r }]) =>
      setBox({ width: r.width, height: r.height }),
    );
    observer.observe(ref.current!);
    return () => observer.disconnect();
  }, []);
  return [ref, box] as const;
}

/** Kotak terbesar berasio sama yang muat di tengah area, dengan jarak tepi. */
export function contain(width: number, height: number, area: { width: number; height: number }, pad = 0) {
  const k = Math.max(0, Math.min((area.width - pad * 2) / width, (area.height - pad * 2) / height));
  const w = width * k;
  const h = height * k;
  return { x: (area.width - w) / 2, y: (area.height - h) / 2, width: w, height: h };
}
