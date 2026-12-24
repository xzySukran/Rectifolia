import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { engine } from '../engine/client';
import type { Quad } from '../engine/geometry';

type Props = { stream: MediaStream; onClose: (photos: File[]) => void };

/** Kamera webcam dengan bingkai tepi kertas langsung. */
export function Camera({ stream, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [quad, setQuad] = useState<Quad | null>(null);
  const [size, setSize] = useState({ width: 16, height: 9 });
  const [shots, setShots] = useState<File[]>([]);

  useEffect(() => {
    dialog.current!.showModal();
    const v = video.current!;
    v.srcObject = stream;
    v.play().catch(() => {});
    let live = true;
    (async () => {
      while (live) {
        if (v.videoWidth) {
          setSize({ width: v.videoWidth, height: v.videoHeight });
          const found = await engine.spot(await createImageBitmap(v)).catch(() => null);
          if (live) setQuad(found);
        }
        await new Promise((next) => setTimeout(next, 180));
      }
    })();
    return () => {
      live = false;
    };
  }, [stream]);

  const shoot = async () => {
    const v = video.current!;
    if (!v.videoWidth) return;
    const canvas = new OffscreenCanvas(v.videoWidth, v.videoHeight);
    canvas.getContext('2d')!.drawImage(v, 0, 0);
    const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.95 });
    setShots((all) => [...all, new File([blob], `kamera-${all.length + 1}.jpg`, { type: blob.type })]);
  };

  return (
    <dialog ref={dialog} className="camera" aria-label="Kamera" onClose={() => onClose(shots)}>
      <div className="camera-view">
        <video ref={video} playsInline muted />
        <svg viewBox={`0 0 ${size.width} ${size.height}`} aria-hidden="true">
          {quad && <path d={`M${quad.map(([x, y]) => `${x * size.width} ${y * size.height}`).join('L')}Z`} />}
        </svg>
        <AnimatePresence>
          {shots.length > 0 && (
            <motion.i
              key={shots.length}
              className="flash"
              initial={{ opacity: 0.9 }}
              animate={{ opacity: 0 }}
              transition={{ duration: 0.35 }}
            />
          )}
        </AnimatePresence>
      </div>
      <footer>
        <span role="status">
          {shots.length ? `${shots.length} foto` : quad ? 'Dokumen terlihat' : 'Arahkan ke dokumen'}
        </span>
        <motion.button
          type="button"
          className="shutter"
          aria-label="Ambil foto"
          whileTap={{ scale: 0.86 }}
          onClick={shoot}
        />
        <button type="button" onClick={() => dialog.current!.close()}>
          {shots.length ? 'Pindai' : 'Tutup'}
        </button>
      </footer>
    </dialog>
  );
}
