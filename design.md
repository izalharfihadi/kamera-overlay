# Kamera Overlay — Desain Teknis

App kamera pribadi berbentuk PWA untuk satu perangkat. Satu foto referensi ditampilkan di atas live view kamera dengan opacity dan mode blend yang bisa diatur, lalu foto kamera disimpan dalam resolusi penuh.

## 1. Batasan dan lingkungan

| Item | Nilai |
|---|---|
| Perangkat | iPhone SE (2nd generation), RAM 3 GB, kamera belakang 12 MP (4032×3024) |
| OS / browser | iOS 27.2.1, Safari 27.2 (UA melaporkan `iPhone OS 18_7`, abaikan) |
| Hosting | GitHub Pages, `https://izalharfihadi.github.io/kamera-overlay/` (HTTPS wajib untuk kamera) |
| Backend | Tidak ada. Tanpa Firebase, tanpa akun, tanpa upload |
| Build | Tidak ada. HTML + CSS + JavaScript biasa, tanpa framework dan dependensi |
| Penyimpanan hasil | App Foto lewat Web Share (`Share → Simpan Gambar`); diterima sebagai trade-off |
| Laptop | Windows yang diblokir dari perangkat USB; jalur native/sideload tertutup |

Di luar lingkup: multi-referensi/galeri, sinkronisasi cloud, penyejajaran otomatis, metadata EXIF, kamera depan (boleh ditambah nanti).

## 2. Hasil uji perangkat (11 Des 2026, `tes.html`)

| Mode | Cara | Hasil |
|---|---|---|
| A | Stream 1920×1080 + `takePhoto({4032×3024})` | **Gagal**: `UnknownError: Internal error` (konsisten) |
| B | Stream 4032×3024 + `takePhoto({4032×3024})` | 3024×4032, 7,9–9 MB, 1,3–2,9 s, EXIF lengkap |
| C | Stream 1080p → `applyConstraints` 12 MP → `takePhoto` | 3024×4032, 5,4–9 MB, 2,2–2,8 s |
| D | Stream 4032×3024 + `takePhoto()` tanpa parameter | 3024×4032, 9 MB, 1,2 s, EXIF lengkap |
| **E** | Stream 4032×3024 → `drawImage` ke canvas → JPEG 0,95 | **3024×4032, 3,5 MB, 0,45 s, tanpa EXIF** |

Temuan:
- `takePhoto()` hanya berhasil jika stream sudah 12 MP.
- Satu jepretan awal (sesi pertama) keluar overexposed (rata-rata luma 207, 32% piksel ≥250); tidak terulang di sesi kedua. Penyebab belum diketahui; dugaan: eksposur belum stabil.
- E tampak lebih halus dan hangat; B–D lebih berbintik. Ketajaman 1:1 belum dibandingkan dengan app Kamera.

**Keputusan: E adalah jalur jepret default.** EXIF tidak dibutuhkan.

## 3. Arsitektur

```
index.html      UI + logika app (satu file)
manifest.json   PWA: nama, ikon, display=standalone, orientation=portrait
sw.js           Service worker: cache app shell untuk offline
icon-180.png    apple-touch-icon
tes.html        Halaman uji kualitas (pindahkan dari index.html saat ini)
design.md       Dokumen ini
```

Modul logis di dalam `index.html` (fungsi biasa, tanpa kelas kecuali perlu):

| Modul | Tanggung jawab |
|---|---|
| `camera` | Buka/tutup stream, tangani `visibilitychange`, wake lock |
| `reference` | Pilih file, decode, perkecil, buat outline, simpan/muat dari IndexedDB |
| `overlay` | Transformasi (geser/zoom/putar), opacity, mode blend, kunci |
| `capture` | Timer, ambil frame (E / frame tertajam / D), encode JPEG |
| `output` | Pratinjau hasil, Web Share, gabungan opsional |
| `store` | IndexedDB (referensi + transform) dan `localStorage` (preferensi kecil) |

## 4. Kamera

```js
const constraints = {
  audio: false,
  video: {
    facingMode: { ideal: 'environment' },
    width:  { ideal: 4032 },
    height: { ideal: 3024 },
  },
};
```

- Verifikasi setelah `loadedmetadata`: `video.videoWidth × video.videoHeight` harus 3024×4032 (portrait). Jika tidak, tampilkan resolusi aktual di UI, jangan diam-diam lanjut.
- `<video playsinline muted autoplay>`. `playsinline` wajib di iOS.
- Tampilkan **utuh 3:4** (`object-fit: contain`), tanpa crop, supaya yang terlihat = yang disimpan. Area kosong di atas/bawah dipakai untuk kontrol.
- `visibilitychange` → `hidden`: hentikan semua track. `visible`: buka ulang. iOS mematikan kamera di latar belakang; jangan mengandalkan stream lama.
- Wake lock: `navigator.wakeLock.request('screen')` saat kamera aktif, lepas saat `hidden`. Bungkus try/catch.
- Stabilisasi: tombol jepret dinonaktifkan sampai 1 s setelah stream siap (mitigasi overexposure di §2).

## 5. Referensi

1. `<input type="file" accept="image/*">` (tanpa `capture`, agar bisa pilih dari Foto).
2. Decode: `createImageBitmap(file, { imageOrientation: 'from-image' })`.
3. Perkecil ke sisi panjang **maks 2048 px** (hemat memori; overlay tidak butuh lebih), simpan sebagai Blob JPEG 0,9.
4. Buat outline sekali (lihat §6.3), simpan sebagai Blob PNG.
5. Simpan ke IndexedDB, store `reference`, key tunggal `current`:

```js
{ image: Blob, outline: Blob, width: number, height: number,
  transform: { x: 0, y: 0, scale: 1, rotation: 0 }, locked: false, updatedAt: number }
```

- Mengganti referensi menimpa `current` dan mereset transform.
- `navigator.storage.persist()` dipanggil sekali; hasilnya ditampilkan, tidak diandalkan.
- Risiko diterima: data hilang jika data situs Safari dihapus.

## 6. Overlay

Overlay adalah elemen `<img>` (atau `<canvas>` untuk outline) yang diposisikan absolut di atas `<video>` dalam satu kontainer 3:4. Tidak digambar ulang per frame.

### 6.1 Transformasi

- Koordinat dalam **satuan relatif kontainer** (x, y dalam fraksi lebar/tinggi; scale relatif terhadap "fit"), supaya tetap benar jika ukuran layar berubah dan bisa dipakai ulang saat membuat gabungan 12 MP.
- CSS: `transform: translate(x, y) rotate(r) scale(s)`, `transform-origin: center`, `will-change: transform`.
- Gestur dengan Pointer Events (`touch-action: none` pada kontainer):
  - 1 jari: geser.
  - 2 jari: zoom (rasio jarak) + putar (selisih sudut), titik tengah sebagai pivot.
- Batas: scale 0,2–5. Rotasi bebas, snap ke kelipatan 90° jika dalam ±3°.
- **Kunci**: abaikan semua gestur pada overlay. Status kunci disimpan di IndexedDB.
- Tombol reset transform.
- Simpan transform ke IndexedDB dengan debounce 300 ms setelah gestur berakhir.

### 6.2 Mode dan opacity

| Mode | Implementasi | Kegunaan |
|---|---|---|
| Normal | `opacity: <slider>` | Pose, komposisi, foto ulang |
| Difference | `mix-blend-mode: difference` + opacity | Cek posisi: area sejajar jadi gelap |
| Garis tepi | Gambar outline PNG transparan + opacity | Menjiplak, menggambar |

- Slider opacity 0–100%, default 50%. Mode dan opacity disimpan di `localStorage`.
- Tombol tahan-untuk-sembunyikan overlay (lihat kamera saja selama ditekan).

### 6.3 Outline

Dihitung sekali saat referensi dipilih, pada salinan sisi panjang 960 px:
1. Grayscale (BT.601).
2. Sobel 3×3, magnitudo `hypot(gx, gy)`.
3. Piksel dengan magnitudo > 72 → putih, alpha `min(255, 110 + (mag − 72)·0,8)`; lainnya transparan.

Diadaptasi dari Photo Re-Enactor (MIT, `ttomohisa/htmlapps-photo-re-enactor`); cantumkan atribusi di kode.

### 6.4 Grid komposisi

Satu `<svg>` absolut di atas video **dan** overlay, ukuran = kontainer 3:4, `pointer-events: none` (gestur referensi tetap berfungsi). Tidak pernah ikut tersimpan di hasil foto maupun gabungan.

| Jenis | Garis (koordinat relatif 0–1) |
|---|---|
| Mati | — |
| Rule of thirds | x = 1/3, 2/3; y = 1/3, 2/3 |
| Phi grid | x = 0,382, 0,618; y = 0,382, 0,618 |
| Spiral emas (Fibonacci) | Lihat di bawah; 4 orientasi |
| Diagonal | Dua diagonal sudut ke sudut + garis tegak lurus dari dua sudut lain ke diagonal (baroque/sinister) |
| Silang tengah | x = 0,5; y = 0,5, panjang 6% sisi pendek |

Gaya: `stroke: rgba(255,255,255,.6)`, lebar 1 px dengan `vector-effect: non-scaling-stroke`, ditambah bayangan gelap tipis (`filter: drop-shadow(0 0 1px rgba(0,0,0,.6))`) agar terlihat di area terang.

**Spiral emas.** Dibuat di ruang emas portrait `viewBox="0 0 1 1.618"` dengan `preserveAspectRatio="none"`, sehingga **diregangkan** ke 3:4 (busur menjadi sedikit elips; disengaja). Algoritma: mulai dari persegi panjang emas penuh, ulangi 10 kali: potong persegi dari sisi yang bergiliran (atas → kanan → bawah → kiri); seperempat busur berjalan dari titik akhir busur sebelumnya ke sudut seberang dalam persegi itu; sisa persegi panjang menjadi input iterasi berikutnya. Gambar juga garis potong persegi (tipis, opacity 0,35) karena berguna sebagai panduan.

```js
// Ruang emas portrait 1 × 1,618. Persegi dipotong bergiliran atas → kanan → bawah → kiri.
// Tiap busur berjalan dari titik akhir busur sebelumnya ke sudut seberang dalam perseginya.
function goldenSpiral(n = 10) {
  let r = { x: 0, y: 0, w: 1, h: 1.618 }, p = [0, 0], d = 'M0,0 ', cuts = [];
  for (let i = 0; i < n; i++) {
    const s = Math.min(r.w, r.h);
    const sq = [
      [r.x, r.y],                 // atas
      [r.x + r.w - s, r.y],       // kanan
      [r.x, r.y + r.h - s],       // bawah
      [r.x, r.y],                 // kiri
    ][i % 4];
    r = [
      { x: r.x, y: r.y + s, w: r.w, h: r.h - s },
      { x: r.x, y: r.y, w: r.w - s, h: r.h },
      { x: r.x, y: r.y, w: r.w, h: r.h - s },
      { x: r.x + s, y: r.y, w: r.w - s, h: r.h },
    ][i % 4];
    p = [2 * sq[0] + s - p[0], 2 * sq[1] + s - p[1]]; // sudut seberang
    d += `A${s},${s} 0 0 1 ${p} `;
    cuts.push({ x: sq[0], y: sq[1], s });             // untuk garis potong
  }
  return { d, cuts };
}
```

Kesinambungan titik ujung busur sudah diverifikasi dengan skrip (10 iterasi, semua titik di dalam bingkai). Arah lengkung (`sweep-flag = 1`) sudah dicek secara hitungan: pusat tiap busur jatuh di sudut dalam perseginya. Tampilan di layar belum dilihat.

**Orientasi spiral**: tombol siklus 4 posisi, diterapkan sebagai transform pada grup SVG: `scale(1,1)`, `scale(-1,1)`, `scale(1,-1)`, `scale(-1,-1)` (dengan translate yang sesuai), sehingga pusat spiral bisa di keempat kuadran.

**Kontrol**: tombol grid di bar atas, tap = ganti jenis, tahan = ganti orientasi (hanya saat spiral). Jenis dan orientasi disimpan di `localStorage` (`grid.type`, `grid.orientation`).

### 6.5 Cadangan WebGL

Hanya jika uji §11 menunjukkan preview tersendat dengan `mix-blend-mode`. Satu `<canvas>` WebGL menggambar tekstur video + tekstur referensi dengan shader normal/difference/outline. Tidak diimplementasikan di awal.

## 7. Jepret

### 7.1 Timer

- Pilihan: mati / 3 / 5 / 10 s, siklus lewat satu tombol. Disimpan di `localStorage`.
- Hitung mundur angka besar di tengah layar. Menekan tombol jepret lagi saat hitung mundur = batal.
- Timer bergantung pada `setTimeout` per detik; jika halaman jadi `hidden`, batalkan.
- Pengambilan frame dimulai **setelah** hitung mundur selesai.

### 7.2 Jalur E (default)

```js
const c = new OffscreenCanvas(video.videoWidth, video.videoHeight); // fallback: <canvas>
c.getContext('2d').drawImage(video, 0, 0);
const blob = await c.convertToBlob({ type: 'image/jpeg', quality: 0.95 });
```

- Ukuran canvas = ukuran frame asli. Jangan diperkecil.
- Lepaskan canvas setelah encode (`width = height = 0`) untuk membebaskan memori.

### 7.3 Pemilihan frame tertajam (tahap 4)

Ganti satu `drawImage` dengan:
1. Ambil N = 5 frame via `video.requestVideoFrameCallback` (satu per frame baru).
2. Tiap frame: `createImageBitmap(video)` untuk frame penuh, dan `drawImage(video, sx, sy, 512, 512, 0, 0, 512, 512)` dari **potongan tengah pada resolusi asli** ke canvas 512×512.
3. Skor = varians Laplacian (grayscale, kernel `4·p − atas − bawah − kiri − kanan`).
4. Simpan hanya bitmap terbaik; `close()` yang kalah segera (maks 2 bitmap hidup, ±48 MB masing-masing).
5. Gambar bitmap pemenang ke canvas penuh → JPEG 0,95 → `close()`.

```js
function sharpness({ data: d, width: w, height: h }) {
  const g = new Float32Array(w * h);
  for (let i = 0; i < g.length; i++) g[i] = d[i*4]*.299 + d[i*4+1]*.587 + d[i*4+2]*.114;
  let sum = 0, sq = 0, n = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y*w + x, l = 4*g[i] - g[i-1] - g[i+1] - g[i-w] - g[i+w];
    sum += l; sq += l*l; n++;
  }
  return sq/n - (sum/n)**2;
}
```

Batasan: hanya menilai area tengah; membantu goyangan tangan, bukan fokus yang salah. Jika timeout 1 s tercapai sebelum N frame, pakai yang terbaik sejauh ini.

### 7.4 Jalur D (opsional, "kualitas maksimal")

Toggle di pengaturan. `new ImageCapture(track).takePhoto()` **tanpa parameter**, hanya saat stream 12 MP. Jika gagal, jatuh ke jalur E dan tampilkan pesan. Jangan pernah memanggil saat stream 1080p (mode A gagal).

## 8. Output

- Setelah jepret: pratinjau hasil + tombol **Simpan** dan **Ulangi**. Kamera tetap hidup di belakang.
- Simpan:

```js
const file = new File([blob], `overlay-${yyyyMMdd-HHmmss}.jpg`, { type: 'image/jpeg' });
if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] });
```

  `navigator.share` harus dipanggil langsung dari gestur pengguna (tap tombol Simpan), bukan setelah `await` panjang. Karena itu encode dilakukan saat jepret, bukan saat Simpan. `AbortError` (pengguna menutup sheet) bukan error.
- Hasil hanya disimpan di memori sampai foto berikutnya; tidak ada galeri di dalam app.

### 8.1 Gabungan overlay (tahap 5)

Toggle "Simpan dengan overlay". Gambar frame 12 MP, lalu referensi dengan transform yang sama (dikonversi dari satuan relatif ke piksel 3024×4032), `globalAlpha` = opacity, `globalCompositeOperation` = `'source-over'` / `'difference'`. Outline digambar dari PNG-nya. Hasilnya file kedua; foto bersih tetap tersedia.

## 9. PWA

- `manifest.json`: `display: "standalone"`, `orientation: "portrait"`, `start_url: "./"`, `scope: "./"`.
- `<link rel="apple-touch-icon" href="icon-180.png">`, `<meta name="apple-mobile-web-app-capable" content="yes">`.
- `sw.js`: cache-first untuk app shell, versi cache dinaikkan tiap rilis.
- Belum terverifikasi: apakah izin kamera diminta ulang setiap kali app dibuka dari layar utama. Uji di tahap 3; jika mengganggu, pakai Safari biasa.

## 10. UI

```
┌──────────────────────┐
│ [ref] [mode] [grid] [timer] │  bar atas
├──────────────────────┤
│                      │
│  video 3:4 + overlay │  area gestur
│                      │
├──────────────────────┤
│ opacity ───●──────── │
│ [kunci]  (◉)  [tahan]│  bar bawah, tombol jepret di tengah
└──────────────────────┘
```

Target sentuh ≥ 44 pt. Semua teks UI dalam Bahasa Indonesia.

## 11. Tahapan dan kriteria lulus

| Tahap | Isi | Lulus jika (diuji di iPhone SE 2020) |
|---|---|---|
| 1 | Kamera 12 MP, pilih referensi, opacity, normal + difference, jepret E, Simpan | Preview tidak tersendat dengan overlay difference; resolusi tampil 3024×4032; hasil sejajar dengan yang terlihat |
| 2 | Geser/zoom/putar, kunci, reset, persistensi IndexedDB, timer, grid | Referensi + posisi kembali setelah app ditutup dan dibuka; timer bisa dibatalkan; spiral menyambung di 4 orientasi dan grid tidak ada di hasil foto |
| 3 | Outline, manifest, ikon, service worker | Bisa dibuka offline dari layar utama |
| 4 | Pemilihan frame tertajam | ≤ 0,5 s per jepret; tidak crash setelah 20 jepret beruntun |
| 5 | Jalur D opsional, gabungan overlay | D jatuh ke E saat gagal; gabungan sejajar dengan preview |

Jika tahap 1 tersendat: coba §6.5 (WebGL). Jika masih tersendat: preview 1080p, naikkan ke 12 MP saat jepret (belum diuji untuk jalur E; perlu jeda stabilisasi).

## 12. Pertanyaan terbuka

- Ketajaman E vs app Kamera pada skala 1:1.
- Penyebab satu kali overexposure di sesi pertama.
- Frame rate aktual stream 12 MP di SE 2020.
- Tekanan memori `createImageBitmap` 12 MP berturut-turut.
- Perilaku izin kamera pada PWA layar utama di iOS 27.
