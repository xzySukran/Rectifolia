import { clamp, homography, invert, type Quad } from '../engine/geometry';

const canvas = (width: number, height: number) =>
  Object.assign(document.createElement('canvas'), { width, height });
const context = (c: HTMLCanvasElement) => c.getContext('2d', { willReadFrequently: true })!;

/** Surat contoh yang difoto miring di atas meja, digambar dengan kanvas. */
export async function demoPhoto(): Promise<File> {
  const d = canvas(840, 1188),
    g = context(d);
  g.fillStyle = '#fbfaf5';
  g.fillRect(0, 0, 840, 1188);
  g.fillStyle = '#17457a';
  g.fillRect(70, 70, 64, 64);
  g.font = '700 34px Arial';
  g.fillText('Koperasi Contoh', 156, 102);
  g.fillStyle = '#555';
  g.font = '20px Arial';
  g.fillText('Telepon 555-0142', 156, 132);
  g.fillStyle = '#17457a';
  g.fillRect(70, 160, 700, 4);
  g.fillStyle = '#1a1a1a';
  g.font = '700 32px Arial';
  g.fillText('Surat keterangan anggota', 70, 232);
  g.font = '22px Arial';
  [
    'Dokumen ini hanya contoh untuk mencoba pemindai.',
    '',
    'Foto diambil miring dan ada bayangan di satu sisi.',
    'Pemindai mencari empat sudut kertas, meluruskannya,',
    'lalu memutihkan latar supaya teks mudah dibaca.',
    '',
    'Buka Potong jika tepinya kurang pas.',
  ].forEach((t, i) => g.fillText(t, 70, 300 + i * 38));
  g.strokeStyle = '#8a8a8a';
  g.lineWidth = 2;
  const rows = [
    ['Keterangan', 'Jumlah'],
    ['Simpanan pokok', 'Rp100.000'],
    ['Simpanan wajib', 'Rp50.000'],
    ['Total', 'Rp150.000'],
  ];
  rows.forEach((r, i) => {
    g.strokeRect(70, 610 + i * 54, 470, 54);
    g.strokeRect(540, 610 + i * 54, 230, 54);
    g.font = (i % 3 ? '' : '700 ') + '22px Arial';
    g.fillText(r[0], 88, 645 + i * 54);
    g.fillText(r[1], 558, 645 + i * 54);
  });
  g.font = '22px Arial';
  g.fillText('Pengurus', 560, 910);
  g.strokeStyle = '#1d3f9b';
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(550, 980);
  g.bezierCurveTo(590, 890, 610, 1010, 640, 950);
  g.bezierCurveTo(660, 910, 670, 1010, 750, 935);
  g.stroke();
  const W = 1200,
    H = 1500,
    c = canvas(W, H),
    k = context(c);
  k.fillStyle = '#7a4d2c';
  k.fillRect(0, 0, W, H);
  for (let i = 0; i < 150; i++) {
    k.fillStyle = i % 2 ? '#5e381d2e' : '#a06b402e';
    k.fillRect(0, (i * 97) % H, W, 3 + (i % 9));
  }
  const q: Quad = [
    [232, 176],
    [948, 120],
    [1062, 1282],
    [120, 1372],
  ];
  k.save();
  k.filter = 'blur(14px)';
  k.fillStyle = '#0008';
  k.beginPath();
  q.forEach((p, i) => k[i ? 'lineTo' : 'moveTo'](p[0] + 12, p[1] + 20));
  k.fill();
  k.restore();
  const im = k.getImageData(0, 0, W, H),
    D = im.data,
    s = g.getImageData(0, 0, 840, 1188).data,
    m = invert(homography(q));
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const z = m[6] * x + m[7] * y + m[8],
        u = (m[0] * x + m[1] * y + m[2]) / z,
        v = (m[3] * x + m[4] * y + m[5]) / z,
        i = (y * W + x) * 4,
        l = 0.96 - 0.42 * clamp((x * 0.7 + y * 0.5 - 620) / 900, 0, 1);
      if (u >= 0 && v >= 0 && u < 1 && v < 1) {
        const X = Math.min(u * 840, 838.9),
          Y = Math.min(v * 1188, 1186.9),
          a = X | 0,
          b = Y | 0,
          fx = X - a,
          fy = Y - b,
          j = (b * 840 + a) * 4;
        for (let n = 0; n < 3; n++)
          D[i + n] =
            (s[j + n] * (1 - fx) + s[j + 4 + n] * fx) * (1 - fy) +
            (s[j + 3360 + n] * (1 - fx) + s[j + 3364 + n] * fx) * fy;
      }
      for (let n = 0; n < 3; n++) D[i + n] *= l * (n === 2 ? 0.92 : 1);
    }
  k.putImageData(im, 0, 0);
  const blob = await new Promise<Blob | null>((done) => c.toBlob(done, 'image/jpeg', 0.92));
  return new File([blob!], 'contoh.jpg', { type: 'image/jpeg' });
}
