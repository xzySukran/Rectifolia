import { AnimatePresence, motion, Reorder } from 'motion/react';
import { useEffect, useRef } from 'react';
import type { Item } from '../types';
import { PageCanvas } from './PageCanvas';

type Props = {
  items: Item[];
  currentId?: string;
  onSelect: (id: string) => void;
  onReorder: (items: Item[]) => void;
  axis: 'x' | 'y';
};
const canDrag = matchMedia('(pointer: fine)').matches;

/** Daftar halaman. Dengan mouse bisa diseret untuk mengubah urutan. */
export function Rail({ items, currentId, onSelect, onReorder, axis }: Props) {
  const nav = useRef<HTMLElement>(null);
  useEffect(() => {
    nav.current!.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [currentId]);
  return (
    <nav ref={nav} className="rail" aria-label="Halaman">
      <Reorder.Group key={axis} axis={axis} values={items} onReorder={onReorder} layoutScroll>
        <AnimatePresence initial={false}>
          {items.map((item, i) => (
            <Reorder.Item
              key={item.id}
              value={item}
              dragListener={canDrag}
              initial={{ opacity: 0, scale: 0.7 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.7 }}
              transition={{ type: 'spring', bounce: 0.2, duration: 0.45 }}
              whileDrag={{ scale: 1.06, zIndex: 2 }}
            >
              <button
                type="button"
                className="thumb"
                aria-label={`Buka halaman ${i + 1}`}
                aria-current={item.id === currentId || undefined}
                onClick={() => onSelect(item.id)}
              >
                {item.id === currentId && (
                  <motion.span
                    layoutId="thumb"
                    className="thumb-on"
                    transition={{ type: 'spring', bounce: 0.2, duration: 0.45 }}
                  />
                )}
                <span className="thumb-page">
                  {item.page ? (
                    <PageCanvas page={item.page} max={220} />
                  ) : (
                    <img src={item.url} alt="" className="thumb-wait" />
                  )}
                </span>
                <span>{i + 1}</span>
              </button>
            </Reorder.Item>
          ))}
        </AnimatePresence>
      </Reorder.Group>
    </nav>
  );
}
