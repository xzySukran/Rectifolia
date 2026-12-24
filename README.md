<p align="center">
  <img src="./assets/readme/hero.svg" width="100%" alt="Rectifolia, pemindai dokumen di browser. Foto surat yang miring menjadi halaman lurus.">
</p>

Rectifolia mengubah foto kertas menjadi dokumen yang rapi. Unggah fotonya, lalu aplikasi memotong tepi kertas, meluruskan tiap baris, membersihkan bayangan, dan menyimpannya sebagai PDF, Word, atau gambar. Pemindaian berjalan di browser, tanpa server.

> **Rectifolia** berasal dari bahasa Latin: *rectus*, lurus, dan *folium*, yang berarti daun sekaligus lembar kertas. Artinya kurang lebih "lembaran yang lurus".

<p align="center">
  <img src="./assets/readme/tampilan.png" width="100%" alt="Empat tampilan: tepi kertas ditemukan, lampu pemindai membuka hasil, halaman selesai, dan pilihan simpan.">
</p>


## Yang bisa dilakukan

- **Memotong dan meluruskan otomatis.** Foto miring, menyamping, terbalik, dan kertas yang agak bergelombang ikut dirapikan. Sudutnya tetap bisa digeser sendiri.
- **Enam filter.** Dokumen, Warna, Cerahkan, Abu-abu, Hitam putih, dan Asli, masing-masing dengan pratinjau.
- **Banyak halaman.** Urutkan, putar, hapus, dan urungkan. Draf tersimpan di browser.
- **Tiga jenis file.** PDF, Word (`.docx`), atau gambar JPG dan PNG. Beberapa gambar dibungkus dalam satu ZIP.
- **Ponsel, tablet, dan desktop.** Alat pindah ke bawah di layar tegak dan ke samping di layar lebar.

## Cara kerjanya

<p align="center">
  <img src="./assets/readme/alur.svg" width="100%" alt="Enam langkah: cari kertas, rapatkan tepi, baca arah, ratakan baris, ambil ulang piksel, bersihkan.">
</p>

Pemutaran satu sudut tidak cukup untuk kertas yang bergelombang, karena baris atas dan baris bawah bisa miring ke arah berbeda. `straighten.ts` mengambil garis dasar tiap baris teks dan garis tabel, lalu mencari satu permukaan lengkung yang membuat semuanya mendatar. Margin kiri dan kanan ditegakkan dengan cara yang sama.

Semua koreksi digabung menjadi satu peta koordinat. Piksel foto hanya diambil ulang satu kali, jadi teks tidak kabur berlapis.

## Alur komunikasi komponen

<p align="center">
  <img src="./assets/readme/komponen.svg" width="100%" alt="Komponen mengirim aksi ke App dan usePages, yang memanggil worker lewat client dan menyimpan draf ke IndexedDB.">
</p>

Data mengalir satu arah. Komponen menerima `props` dan mengirim aksi, sedangkan daftar halaman hanya diubah di `usePages`. Satu foto yang diunggah melewati urutan ini:

```mermaid
sequenceDiagram
  actor P as Pengguna
  participant A as App
  participant H as usePages
  participant W as Worker
  participant S as Stage
  P->>A: pilih foto
  A->>H: add(files)
  H-->>S: foto tampil, lampu mulai menyapu
  H->>W: engine.open(id, foto)
  W-->>H: sudut, arah, lengkung
  H-->>S: halaman siap
  S->>W: engine.render(page, 1300)
  W-->>S: gambar bersih
  S-->>P: garis tepi, tarik lurus, hasil terbuka
  H->>H: simpan draf ke IndexedDB
```

### Kontrak mesin pemindai

Komponen tidak pernah menyentuh worker langsung. Mereka memanggil `engine` seperti fungsi async biasa.

| Panggilan | Hasil |
| --- | --- |
| `open(id, photo)` | Foto tersimpan, sudut kertas, arah, dan lengkung |
| `locate(source)` | Sudut kertas baru |
| `measure(source, edge)` | Arah dan lengkung setelah sudut diubah |
| `render(page, max)` | `ImageBitmap` untuk pratinjau |
| `encode(page, max, type, quality)` | File gambar siap ekspor beserta ukurannya |
| `spot(frame)` | Sudut kertas untuk bingkai kamera, atau `null` |

Setiap kegagalan punya bentuk yang sama, dan bisa dibaca dari `error.cause`:

```json
{ "type": "engine/failed", "title": "Gagal menjalankan render", "detail": "..." }
```

## Teknologi

| Bagian | Teknologi |
| --- | --- |
| Antarmuka | React 19, TypeScript 7 |
| Animasi | Motion 15, `@starting-style`, `matrix3d` |
| Mesin gambar | Web Worker, OffscreenCanvas, tanpa pustaka tambahan |
| Ekspor | Penulis PDF dan DOCX sendiri, fflate untuk ZIP |
| Penyimpanan | IndexedDB |
| Gaya | CSS bawaan: nesting, `light-dark()`, `:has()`, `<dialog>` |
| Alat | Vite 8, Vitest 5 |

## Struktur

```text
src/
├── engine/       mesin pindai, tidak bergantung pada React
│   ├── geometry.ts    titik, segi empat, homografi
│   ├── detect.ts      cari dan rapatkan tepi kertas
│   ├── straighten.ts  arah halaman dan lengkung baris
│   ├── warp.ts        pindahkan foto ke halaman lurus
│   ├── clean.ts       filter
│   ├── worker.ts      pintu masuk worker
│   └── client.ts      pemanggil dari sisi React
├── components/   satu file per komponen
├── hooks/        daftar halaman, ukuran area, media query
└── lib/          PDF, DOCX, ekspor, draf, surat contoh
```

## Lisensi

[Lisensi Rectifolia 1.0](./LICENSE). Bebas dipakai, termasuk untuk usaha. Tidak boleh diakui sebagai karya sendiri atau diterbitkan ulang tanpa pengembangan. Karya turunan harus menambahkan teknologi atau fungsi baru dan mencantumkan:

> Dibuat berdasarkan Rectifolia, hak cipta (c) 2026 Pemilik proyek Rectifolia.

Komponen pihak ketiga tetap memakai [lisensinya masing-masing](./public/THIRD-PARTY-LICENSES.txt).
