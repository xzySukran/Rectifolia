import { Camera as CameraIcon, Check, ImageUp, Maximize, Share, WandSparkles, X } from 'lucide-react';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Camera } from './components/Camera';
import { Cropper, type Edge } from './components/Cropper';
import { ExportSheet } from './components/ExportSheet';
import { Home } from './components/Home';
import { Inspector } from './components/Inspector';
import { Logo } from './components/Logo';
import { Rail } from './components/Rail';
import { ReadSheet, type Reader } from './components/ReadSheet';
import { Stage } from './components/Stage';
import { engine } from './engine/client';
import { FULL } from './engine/geometry';
import { useMedia } from './hooks/useMedia';
import { usePages } from './hooks/usePages';
import { demoPhoto } from './lib/demo';

const touch = matchMedia('(pointer: coarse)').matches;
const edgeHint = ({ found }: Edge) =>
  found
    ? 'Tepi kertas ditemukan. Geser titik bila perlu.'
    : found === null
      ? 'Tepi diatur manual.'
      : 'Seluruh foto dipakai. Geser titik ke sudut kertas bila perlu.';

export function App() {
  const [toast, setToast] = useState('');
  const notify = useCallback((text: string) => setToast(text), []);
  const pages = usePages(notify);
  const { items, current, index } = pages;
  const page = current?.page;
  const ready = items.flatMap((item) => item.page ?? []);

  const [crop, setCrop] = useState<Edge>();
  const [sheet, setSheet] = useState<'export' | 'read'>();
  const [name, setName] = useState('');
  const [read, setRead] = useState<{ key: string; texts: string[] }>();
  const [reader, setReader] = useState<Reader>();
  const [stream, setStream] = useState<MediaStream>();
  const [dropping, setDropping] = useState(false);
  const upload = useRef<HTMLInputElement>(null);
  const shoot = useRef<HTMLInputElement>(null);
  const side = useMedia('(min-width: 900px), (orientation: landscape) and (max-height: 560px)');

  // Teks hanya berlaku untuk susunan halaman yang sama dengan saat dibaca.
  const readKey = ready.map((p) => p.id + p.rotate + p.quad).join('|');
  const texts = read?.key === readKey ? read.texts : undefined;

  const addPages = pages.add;
  const add = useCallback(
    (files: Iterable<File>) => {
      setCrop(undefined);
      addPages(files);
    },
    [addPages],
  );

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(''), 5000);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    window.claude
      ?.use('sample')
      .then(async (sample) => sample && (await sample.limits()).images && setReader(() => sample))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const stop = new AbortController();
    const on = <K extends keyof WindowEventMap>(type: K, act: (e: WindowEventMap[K]) => void) =>
      addEventListener(type, act, { signal: stop.signal });
    const carriesFiles = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files');
    on('dragover', (e) => {
      if (!carriesFiles(e)) return;
      e.preventDefault();
      setDropping(true);
    });
    on('dragleave', (e) => !e.relatedTarget && setDropping(false));
    on('drop', (e) => {
      if (!carriesFiles(e)) return;
      e.preventDefault();
      setDropping(false);
      add(e.dataTransfer!.files);
    });
    on('paste', (e) => e.clipboardData?.files.length && add(e.clipboardData.files));
    return () => stop.abort();
  }, [add]);

  const pick = (e: ChangeEvent<HTMLInputElement>) => {
    add([...(e.target.files ?? [])]);
    e.target.value = '';
  };
  const openCamera = async () => {
    if (touch || !navigator.mediaDevices?.getUserMedia) return shoot.current!.click();
    try {
      setStream(
        await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment', width: { ideal: 3840 }, height: { ideal: 2160 } },
        }),
      );
    } catch {
      setToast('Kamera tidak tersedia di sini. Pakai Unggah foto.');
    }
  };
  const closeCamera = (photos: File[]) => {
    stream?.getTracks().forEach((track) => track.stop());
    setStream(undefined);
    if (photos.length) add(photos);
  };
  const select = (id: string) => {
    setCrop(undefined);
    pages.select(id);
  };
  const applyCrop = async () => {
    if (!page || !crop) return;
    const edge = crop;
    setCrop(undefined);
    pages.patch(page.id, { ...edge, ...(await engine.measure(page, edge)) });
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className={`app${items.length ? '' : ' empty'}${side ? ' side' : ''}`}>
        <header className="top">
          <Logo />
          <span className="spacer" />
          <AnimatePresence initial={false}>
            {items.length > 0 && (
              <motion.div
                key="actions"
                className="top-actions"
                initial={{ opacity: 0, y: -12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
              >
                <motion.button
                  type="button"
                  onClick={openCamera}
                  aria-label="Buka kamera"
                  whileTap={{ scale: 0.94 }}
                >
                  <CameraIcon aria-hidden /> <span>Kamera</span>
                </motion.button>
                <motion.button
                  type="button"
                  onClick={() => upload.current!.click()}
                  aria-label="Unggah foto"
                  whileTap={{ scale: 0.94 }}
                >
                  <ImageUp aria-hidden /> <span>Unggah</span>
                </motion.button>
                <motion.button
                  type="button"
                  className="primary"
                  onClick={() => setSheet('export')}
                  disabled={!ready.length || ready.length < items.length}
                  whileTap={{ scale: 0.94 }}
                >
                  <Share aria-hidden /> Simpan
                </motion.button>
              </motion.div>
            )}
          </AnimatePresence>
        </header>
        <input
          ref={upload}
          id="upload"
          className="sr"
          tabIndex={-1}
          aria-hidden
          type="file"
          accept="image/*"
          multiple
          onChange={pick}
        />
        <input
          ref={shoot}
          id="shoot"
          className="sr"
          tabIndex={-1}
          aria-hidden
          type="file"
          accept="image/*"
          capture="environment"
          onChange={pick}
        />

        <AnimatePresence mode="wait" initial={false}>
          {!items.length ? (
            pages.loaded && (
              <Home
                key="home"
                onUpload={() => upload.current!.click()}
                onCamera={openCamera}
                onDemo={async () => add([await demoPhoto()])}
              />
            )
          ) : (
            <motion.div
              key="desk"
              className="desk"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
            >
              <Rail
                items={items}
                currentId={current?.id}
                onSelect={select}
                onReorder={pages.reorder}
                axis={side ? 'y' : 'x'}
              />
              <main className={crop ? 'stage dark' : 'stage'}>
                <AnimatePresence mode="popLayout">
                  {crop && page && current ? (
                    <Cropper key="crop" page={page} url={current.url} edge={crop} onChange={setCrop} />
                  ) : (
                    current && (
                      <motion.div
                        key={current.id}
                        className="stage-slot"
                        initial={{ opacity: 0, scale: 0.96 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.96 }}
                        transition={{ duration: 0.22 }}
                      >
                        <Stage item={current} />
                      </motion.div>
                    )
                  )}
                </AnimatePresence>
                <p className="caption">
                  {crop ? edgeHint(crop) : `Halaman ${index + 1} dari ${items.length}`}
                </p>
              </main>
              <AnimatePresence mode="popLayout" initial={false}>
                {crop && page ? (
                  <motion.div
                    key="crop-tools"
                    className="crop-tools"
                    initial={{ opacity: 0, y: 24 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 24 }}
                  >
                    <button type="button" onClick={() => setCrop(undefined)}>
                      <X aria-hidden /> Batal
                    </button>
                    <button
                      type="button"
                      onClick={() => engine.locate(page).then((edge) => setCrop((now) => now && edge))}
                    >
                      <WandSparkles aria-hidden /> Otomatis
                    </button>
                    <button type="button" onClick={() => setCrop({ quad: FULL, found: false })}>
                      <Maximize aria-hidden /> Semua foto
                    </button>
                    <motion.button
                      type="button"
                      className="primary"
                      onClick={applyCrop}
                      whileTap={{ scale: 0.94 }}
                    >
                      <Check aria-hidden /> Selesai
                    </motion.button>
                  </motion.div>
                ) : (
                  <Inspector
                    key="inspector"
                    page={page}
                    first={index === 0}
                    last={index === items.length - 1}
                    onChange={(change) => page && pages.patch(page.id, change)}
                    onCrop={() => page && setCrop({ quad: page.quad, found: page.found })}
                    onSpread={() => {
                      pages.spread(page!);
                      setToast(`Filter dipakai di ${items.length} halaman.`);
                    }}
                    onMove={pages.move}
                    onRemove={pages.removeCurrent}
                    onRead={reader && (() => setSheet('read'))}
                  />
                )}
              </AnimatePresence>
            </motion.div>
          )}
        </AnimatePresence>

        <ExportSheet
          open={sheet === 'export'}
          onClose={() => setSheet(undefined)}
          pages={ready}
          name={name}
          onName={setName}
          texts={texts}
          onClear={() => {
            setSheet(undefined);
            pages.clear();
          }}
        />
        {reader && (
          <ReadSheet
            open={sheet === 'read'}
            onClose={() => setSheet(undefined)}
            pages={ready}
            reader={reader}
            texts={texts}
            onRead={(found, title) => {
              setRead({ key: readKey, texts: found });
              setName((old) => old || title);
            }}
          />
        )}
        {stream && <Camera stream={stream} onClose={closeCamera} />}

        <div className="toasts" role="status">
          <AnimatePresence>
            {(pages.removed || toast) && (
              <motion.div
                key={pages.removed?.text ?? toast}
                className="toast"
                initial={{ opacity: 0, y: 24, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 12 }}
                transition={{ type: 'spring', bounce: 0.25, duration: 0.45 }}
              >
                {pages.removed?.text ?? toast}
                {pages.removed && (
                  <button type="button" onClick={pages.restore}>
                    Urungkan
                  </button>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        <AnimatePresence>
          {dropping && (
            <motion.div
              className="drop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              <motion.p initial={{ scale: 0.9 }} animate={{ scale: 1 }}>
                Lepaskan foto di sini
              </motion.p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}
