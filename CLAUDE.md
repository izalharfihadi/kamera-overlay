# Aturan proyek

## Versioning

Semantic versioning `MAJOR.MINOR.PATCH`. Versi ditulis di dua tempat yang harus sama:
- `sw.js`: `const CACHE = 'kamera-overlay-X.Y.Z'`. Service worker memakai cache-first, jadi tanpa kenaikan versi iPhone terus memuat versi lama.
- `index.html`: `const VERSION = 'X.Y.Z'`, tampil di panel pengaturan untuk mengecek versi yang berjalan di iPhone.

Kapan naik:
- **MAJOR** (`2.0.0`): data tersimpan tidak terbaca lagi atau hilang (struktur IndexedDB `reference`/`current`, kunci `localStorage`), atau fitur yang ada dihapus/diubah sehingga cara pakai berubah.
- **MINOR** (`1.2.0`): fitur baru, cara pakai lama tetap sama.
- **PATCH** (`1.1.1`): perbaikan bug, tampilan, teks, atau performa tanpa fitur baru.

Aturan:
- Setiap commit yang mengubah file app shell (`index.html`, `manifest.json`, `icon-180.png`, `sw.js`) **wajib** menaikkan versi satu langkah, di commit yang sama. Naik MINOR/MAJOR mereset angka di kanannya ke 0.
- Satu kenaikan per commit; pilih tingkat tertinggi dari perubahan di commit itu.
- File baru yang dimuat app ditambahkan ke `SHELL` di `sw.js`, dan versi dinaikkan.
- Perubahan yang hanya menyentuh `design.md`, `README.md`, `CLAUDE.md`, `tes.html`, `test.mjs`, atau `.githooks/` tidak menaikkan versi (file itu tidak di-cache).
- Pesan commit yang menaikkan versi diakhiri `(vX.Y.Z)`, contoh: `Perbaiki timer (v1.1.1)`.
- Hook `.githooks/pre-commit` menolak commit yang tidak menaikkan versi, melompat lebih dari satu langkah, atau versi `sw.js` dan `index.html` berbeda. Hook tidak bisa menilai tingkat (major/minor/patch); itu tetap tanggung jawab penulis commit. Aktifkan sekali per clone: `git config core.hooksPath .githooks`. Jangan lewati dengan `--no-verify`.

Riwayat: `v1` (format lama, live 12 Des 2026) = `1.0.0`.
