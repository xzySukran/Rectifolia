import { FileImage, FileText, FileType2 } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { buildFile, saveFile, type Format, type Options } from '../lib/export';
import type { Page } from '../types';
import { Sheet } from './Sheet';

type Props = {
  open: boolean;
  onClose: () => void;
  pages: Page[];
  name: string;
  onName: (name: string) => void;
  texts?: string[];
  onClear: () => void;
};
type Status = { step: 'idle' } | { step: 'work'; done: number } | { step: 'saved' | 'failed'; text: string };

const FORMATS = [
  { value: 'pdf', label: 'PDF', icon: FileText, hint: 'Satu file, siap cetak' },
  { value: 'docx', label: 'Word', icon: FileType2, hint: 'File .docx' },
  { value: 'image', label: 'Gambar', icon: FileImage, hint: 'JPG atau PNG' },
] as const;
const spring = { type: 'spring', bounce: 0.18, duration: 0.45 } as const;
const today = () => new Intl.DateTimeFormat('sv').format(new Date());
const cleanName = (s: string) =>
  s
    .replace(/[\\/:*?"<>|\x00-\x1f]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\.(pdf|docx|jpe?g|png|zip)$/i, '')
    .trim() || `Pindaian ${today()}`;
const sizeOf = (bytes: number) =>
  new Intl.NumberFormat('id', {
    style: 'unit',
    unit: bytes < 1e6 ? 'kilobyte' : 'megabyte',
    maximumFractionDigits: bytes < 1e6 ? 0 : 1,
  }).format(bytes / (bytes < 1e6 ? 1e3 : 1e6));

export function ExportSheet({ open, onClose, pages, name, onName, texts, onClear }: Props) {
  const [format, setFormat] = useState<Format>('pdf');
  const [paper, setPaper] = useState<Options['paper']>('a4');
  const [quality, setQuality] = useState<Options['quality']>('sharp');
  const [image, setImage] = useState<Options['image']>('jpg');
  const [editable, setEditable] = useState(true);
  const [status, setStatus] = useState<Status>({ step: 'idle' });
  const working = status.step === 'work';
  const asText = format === 'docx' && !!texts && editable;

  const run = async () => {
    setStatus({ step: 'work', done: 0 });
    try {
      const options = {
        format,
        name: cleanName(name),
        paper,
        quality,
        image,
        texts: asText ? texts : undefined,
      };
      const { blob, filename } = await buildFile(pages, options, (done) => setStatus({ step: 'work', done }));
      await saveFile(blob, filename);
      setStatus({ step: 'saved', text: `${filename}, ${sizeOf(blob.size)}` });
    } catch (error) {
      setStatus({ step: 'failed', text: error instanceof Error ? error.message : String(error) });
    }
  };
  const close = () => {
    if (!working) setStatus({ step: 'idle' });
    onClose();
  };

  return (
    <Sheet title="Simpan sebagai" open={open} onClose={close}>
      <fieldset className="formats" disabled={working}>
        <legend className="sr">Format</legend>
        {FORMATS.map(({ value, label, icon: Icon, hint }) => (
          <label key={value}>
            <input
              type="radio"
              name="format"
              value={value}
              checked={format === value}
              onChange={() => setFormat(value)}
            />
            {format === value && <motion.i layoutId="format" transition={spring} />}
            <Icon aria-hidden />
            <b>{label}</b>
            <small>{hint}</small>
          </label>
        ))}
      </fieldset>
      <label className="field">
        Nama file
        <input
          id="name"
          type="text"
          value={name}
          placeholder={`Pindaian ${today()}`}
          maxLength={100}
          autoComplete="off"
          onChange={(e) => onName(e.target.value)}
        />
      </label>
      <div className="pair">
        {format === 'image' ? (
          <label className="field">
            Jenis gambar
            <select id="image" value={image} onChange={(e) => setImage(e.target.value as Options['image'])}>
              <option value="jpg">JPG</option>
              <option value="png">PNG</option>
            </select>
          </label>
        ) : (
          <label className="field">
            Ukuran kertas
            <select id="paper" value={paper} onChange={(e) => setPaper(e.target.value as Options['paper'])}>
              <option value="a4">A4</option>
              <option value="f4">F4 / Folio</option>
              <option value="letter">Letter</option>
              <option value="fit">Ikuti dokumen</option>
            </select>
          </label>
        )}
        <label className="field">
          Kualitas
          <select
            id="quality"
            value={quality}
            onChange={(e) => setQuality(e.target.value as Options['quality'])}
          >
            <option value="small">File kecil</option>
            <option value="medium">Sedang</option>
            <option value="sharp">Tajam</option>
          </select>
        </label>
      </div>
      {format === 'docx' && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="note">
          {texts ? (
            <label className="check">
              <input type="checkbox" checked={editable} onChange={(e) => setEditable(e.target.checked)} />
              Isi dengan teks yang bisa diedit
            </label>
          ) : (
            'Tiap halaman masuk ke Word sebagai gambar, jadi tampilannya sama persis tetapi teksnya tidak bisa diedit.'
          )}
        </motion.div>
      )}
      {format === 'image' && pages.length > 1 && (
        <p className="note">{pages.length} gambar disimpan dalam satu file ZIP.</p>
      )}
      <motion.button
        type="button"
        className="primary save"
        onClick={run}
        disabled={working || !pages.length}
        whileTap={{ scale: 0.97 }}
      >
        {working && (
          <motion.i
            className="fill"
            initial={{ scaleX: 0 }}
            animate={{ scaleX: status.done / pages.length }}
            transition={{ ease: 'easeOut' }}
          />
        )}
        <span>
          {working
            ? `Menyusun halaman ${Math.min(status.done + 1, pages.length)} dari ${pages.length}`
            : `Simpan ${FORMATS.find((f) => f.value === format)!.label}`}
        </span>
      </motion.button>
      <div role="status">
        <AnimatePresence mode="wait">
          {(status.step === 'saved' || status.step === 'failed') && (
            <motion.p
              key={status.text}
              className={`outcome ${status.step}`}
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <motion.path
                  d={status.step === 'saved' ? 'M4 13l5 5L20 7' : 'M12 5v9M12 18.500v.1'}
                  initial={{ pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={{ duration: 0.4 }}
                />
              </svg>
              {status.step === 'saved' ? `Tersimpan: ${status.text}` : status.text}
            </motion.p>
          )}
        </AnimatePresence>
      </div>
      <footer>
        <span>Draf hanya tersimpan di browser ini.</span>
        <button type="button" className="link" onClick={onClear} disabled={working}>
          Hapus semua halaman
        </button>
      </footer>
    </Sheet>
  );
}
