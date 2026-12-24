import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Crop,
  RotateCw,
  ScanText,
  Trash2,
  type LucideIcon,
} from 'lucide-react';
import { motion } from 'motion/react';
import { FILTERS, type Page } from '../types';
import { PageCanvas } from './PageCanvas';

type Props = {
  page?: Page;
  first: boolean;
  last: boolean;
  onChange: (change: Partial<Page>) => void;
  onCrop: () => void;
  onSpread: () => void;
  onMove: (by: number) => void;
  onRemove: () => void;
  onRead?: () => void;
};

/** Filter, kecerahan, dan alat untuk halaman yang sedang dibuka. */
export function Inspector({
  page,
  first,
  last,
  onChange,
  onCrop,
  onSpread,
  onMove,
  onRemove,
  onRead,
}: Props) {
  const tools: [string, LucideIcon, () => void, boolean?][] = [
    ['Potong', Crop, onCrop, !page],
    ['Putar', RotateCw, () => page && onChange({ rotate: (page.rotate + 1) % 4 }), !page],
    ['Filter semua', Copy, onSpread, !page || (first && last)],
    ...(onRead ? [['Baca teks', ScanText, onRead, !page] as [string, LucideIcon, () => void, boolean]] : []),
    ['Maju', ChevronLeft, () => onMove(-1), first],
    ['Mundur', ChevronRight, () => onMove(1), last],
    ['Hapus', Trash2, onRemove],
  ];
  return (
    <motion.aside
      className="inspector"
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 24 }}
      transition={{ type: 'spring', bounce: 0.1, duration: 0.45 }}
    >
      <fieldset className="filters" disabled={!page}>
        <legend className="sr">Filter</legend>
        {FILTERS.map(({ mode, label }) => (
          <label key={mode}>
            <input
              type="radio"
              name="filter"
              value={mode}
              checked={page?.mode === mode}
              onChange={() => onChange({ mode })}
            />
            <span className="swatch">
              {page && <PageCanvas page={page} max={220} mode={mode} />}
              {page?.mode === mode && (
                <motion.i layoutId="filter" transition={{ type: 'spring', bounce: 0.25, duration: 0.4 }} />
              )}
            </span>
            {label}
          </label>
        ))}
      </fieldset>
      <label className="bright">
        Kecerahan
        <input
          type="range"
          min={-50}
          max={50}
          value={page?.bright ?? 0}
          disabled={!page}
          onChange={(e) => onChange({ bright: e.target.valueAsNumber })}
        />
        <output>{page?.bright ?? 0}</output>
      </label>
      <div className="tools">
        {tools.map(([label, Icon, act, disabled]) => (
          <motion.button
            key={label}
            type="button"
            onClick={act}
            disabled={disabled}
            whileTap={{ scale: 0.9 }}
          >
            <Icon aria-hidden />
            {label}
          </motion.button>
        ))}
      </div>
    </motion.aside>
  );
}
