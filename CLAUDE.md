# Aturan proyek

## Versioning

Versi app = angka di `CACHE` pada `sw.js` (`kamera-overlay-vN`). Service worker memakai cache-first, jadi tanpa kenaikan versi iPhone terus memuat versi lama.

- Setiap commit yang mengubah file app shell (`index.html`, `manifest.json`, `icon-180.png`, `sw.js`) **wajib** menaikkan N satu angka, di commit yang sama.
- File baru yang dimuat app ditambahkan ke `SHELL` di `sw.js`, dan versi dinaikkan.
- Perubahan yang hanya menyentuh `design.md`, `README.md`, `CLAUDE.md`, `tes.html`, atau `test.mjs` tidak menaikkan versi (file itu tidak di-cache).
- Satu kenaikan per commit, walaupun commit itu mengubah beberapa file shell.
- Pesan commit yang menaikkan versi diakhiri `(vN)`, contoh: `Perbaiki timer (v2)`.
- Sebelum commit, cek: `git diff --cached --name-only` berisi file shell → `git diff --cached sw.js` harus menunjukkan perubahan `CACHE`.
