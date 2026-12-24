export type Sheet = { data: Uint8Array; width: number; height: number; paper: [number, number] };

const utf16 = (s: string) =>
  'FEFF' + Array.from({ length: s.length }, (_, i) => s.charCodeAt(i).toString(16).padStart(4, '0')).join('');

/** PDF 1.4 minimal: satu gambar JPEG per halaman, di tengah kertas. */
export function makePdf(sheets: Sheet[], title: string) {
  const parts: Uint8Array[] = [];
  const offsets: number[] = [];
  let size = 0;
  const write = (chunk: string | Uint8Array) => {
    const bytes = typeof chunk === 'string' ? new TextEncoder().encode(chunk) : chunk;
    parts.push(bytes);
    size += bytes.length;
  };
  const object = (n: number, dict: string, stream?: Uint8Array) => {
    offsets[n] = size;
    write(`${n} 0 obj\n${stream ? dict.replace(/>>$/, `/Length ${stream.length}>>`) : dict}\n`);
    if (stream) [`stream\n`, stream, `\nendstream\n`].forEach(write);
    write('endobj\n');
  };

  write('%PDF-1.4\n');
  write(new Uint8Array([37, 226, 227, 207, 211, 10]));
  object(1, '<</Type/Catalog/Pages 2 0 R>>');
  object(
    2,
    `<</Type/Pages/Count ${sheets.length}/Kids[${sheets.map((_, i) => `${4 + i * 3} 0 R`).join(' ')}]>>`,
  );
  object(3, `<</Title<${utf16(title)}>/Producer(Rectifolia)>>`);
  sheets.forEach(({ data, width, height, paper: [pw, ph] }, i) => {
    const n = 4 + i * 3;
    const k = Math.min(pw / width, ph / height);
    const place = [width * k, 0, 0, height * k, (pw - width * k) / 2, (ph - height * k) / 2].map((v) =>
      v.toFixed(2),
    );
    object(
      n,
      `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${pw.toFixed(2)} ${ph.toFixed(2)}]/Resources<</XObject<</I ${n + 1} 0 R>>>>/Contents ${n + 2} 0 R>>`,
    );
    object(
      n + 1,
      `<</Type/XObject/Subtype/Image/Width ${width}/Height ${height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode>>`,
      data,
    );
    object(n + 2, '<<>>', new TextEncoder().encode(`q ${place.join(' ')} cm /I Do Q`));
  });
  const xref = size;
  const rows = offsets.slice(1).map((o) => `${String(o).padStart(10, '0')} 00000 n \n`);
  write(`xref\n0 ${offsets.length}\n0000000000 65535 f \n${rows.join('')}`);
  write(`trailer\n<</Size ${offsets.length}/Root 1 0 R/Info 3 0 R>>\nstartxref\n${xref}\n%%EOF`);
  return new Blob(parts as BlobPart[], { type: 'application/pdf' });
}
