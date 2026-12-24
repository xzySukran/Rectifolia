import { X } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';

/** Dialog bawaan browser. Animasi buka dan tutupnya memakai @starting-style di CSS. */
export function Sheet({
  title,
  open,
  onClose,
  children,
}: {
  title: string;
  open: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (open) ref.current!.showModal();
    else ref.current!.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      className="sheet-dialog"
      aria-label={title}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
    >
      <div className="sheet-body">
        <header>
          <h2>{title}</h2>
          <button type="button" className="ghost" onClick={onClose} aria-label="Tutup">
            <X aria-hidden />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
