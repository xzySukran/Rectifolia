import { Camera as CameraIcon, ImageUp } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';

type Props = { onUpload: () => void; onCamera: () => void; onDemo: () => void };
const LINES = [92, 100, 96, 100, 58];

/** Layar awal: surat miring yang diluruskan lampu pemindai, langsung memperlihatkan fungsinya. */
export function Home({ onUpload, onCamera, onDemo }: Props) {
  const calm = useReducedMotion();
  const flat = { rotateX: 0, rotateY: 0, rotate: 0, skewX: 0 };
  return (
    <motion.main className="home" exit={{ opacity: 0, scale: 0.98 }} transition={{ duration: 0.25 }}>
      <motion.div
        className="pitch"
        initial={calm ? false : { opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: 'easeOut' }}
      >
        <h1>Foto miring, jadi dokumen lurus.</h1>
        <p>
          Unggah foto kertas. Tepinya dipotong, barisnya diratakan, bayangannya dibersihkan, lalu simpan
          sebagai PDF, Word, atau gambar.
        </p>
        <div className="actions">
          <motion.button type="button" className="primary" onClick={onUpload} whileTap={{ scale: 0.95 }}>
            <ImageUp aria-hidden /> Unggah foto
          </motion.button>
          <motion.button type="button" onClick={onCamera} whileTap={{ scale: 0.95 }}>
            <CameraIcon aria-hidden /> Buka kamera
          </motion.button>
          <button type="button" className="link" onClick={onDemo}>
            Coba dengan surat contoh
          </button>
        </div>
      </motion.div>
      <div className="folder" aria-hidden="true">
        <div className="folder-back" />
        <motion.div
          className="letter"
          initial={calm ? flat : { rotateX: 24, rotateY: -20, rotate: -13, skewX: 6 }}
          animate={flat}
          transition={{ delay: 1, duration: 1.1, ease: [0.65, 0, 0.2, 1] }}
        >
          <div className="letter-head">
            <i />
            <b />
          </div>
          <div className="letter-title" />
          {[0, 1].map((block) => (
            <div key={block} className="letter-text">
              {LINES.map((width, i) => (
                <i key={i} style={{ width: `${width}%` }} />
              ))}
            </div>
          ))}
          <svg viewBox="0 0 120 50">
            <motion.path
              d="M6 34C22 2 30 52 44 26s8 22 30-2 6 20 40-4"
              initial={calm ? false : { pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ delay: 2, duration: 0.9 }}
            />
          </svg>
          {!calm && (
            <>
              <motion.div
                className="letter-shade"
                initial={{ clipPath: 'inset(0 0 0 0)' }}
                animate={{ clipPath: 'inset(100% 0 0 0)' }}
                transition={{ delay: 1.2, duration: 1.1, ease: 'easeInOut' }}
              />
              <motion.i
                className="lamp"
                initial={{ top: '0%', opacity: 0 }}
                animate={{ top: '100%', opacity: [0, 1, 1, 0] }}
                transition={{ delay: 1.2, duration: 1.1, ease: 'easeInOut' }}
              />
            </>
          )}
        </motion.div>
        <div className="folder-front" />
      </div>
    </motion.main>
  );
}
