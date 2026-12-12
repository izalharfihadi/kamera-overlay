// Uji fungsi murni di <script id="core"> index.html. Jalankan: node test.mjs
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
const core = html.match(/<script id="core">([\s\S]*?)<\/script>/)[1];
const { chamfer, refEdges, classify, goldenSpiral, snapGuides, hiEdges, paint } =
  new Function(core + 'return { chamfer, refEdges, classify, goldenSpiral, snapGuides, hiEdges, paint };')();

// Magnet garis bantu, bingkai 300×400.
{
  const S = (cx, cy, hw, hh, edges = true) => snapGuides(cx, cy, hw, hh, 300, 400, edges);
  // Foto 3:4 setelah Reset: pusat + empat tepi.
  assert.deepEqual(S(150, 200, 150, 200), { dx: 0, dy: 0, v: [150, 0, 300], h: [200, 0, 400] });
  // Meleset 4 px → ditarik magnet ke tengah.
  assert.deepEqual(S(154, 197, 50, 50), { dx: -4, dy: 3, v: [150], h: [200] });
  // Meleset 10 px (> 6) → bebas, tanpa garis.
  assert.deepEqual(S(160, 210, 50, 50), { dx: 0, dy: 0, v: [], h: [] });
  // Tepi kiri 5 px dari tepi bingkai → magnet ke tepi.
  assert.deepEqual(S(55, 300, 50, 50), { dx: -5, dy: 0, v: [0], h: [] });
  // Referensi miring: tepi diabaikan, pusat tetap.
  assert.deepEqual(S(53, 202, 50, 50, false), { dx: 0, dy: -2, v: [], h: [200] });
  // Foto 16:9 di tengah: kiri-kanan pas, atas-bawah tidak.
  assert.deepEqual(S(150, 200, 150, 84.4), { dx: 0, dy: 0, v: [150, 0, 300], h: [200] });
  // Dua kandidat dalam jangkauan → yang terdekat menang.
  assert.equal(S(146, 200, 148, 50).dx, 2); // kiri -2→0 (+2) mengalahkan pusat 146→150 (+4) dan kanan 294→300 (+6)
}

// Chamfer 3-4 dari satu titik.
{
  const w = 10, h = 10, e = new Uint8Array(w * h), d = new Uint16Array(w * h);
  e[5 * w + 5] = 1; chamfer(e, w, h, d);
  assert.deepEqual([d[5 * w + 5], d[5 * w + 6], d[6 * w + 6], d[5 * w + 7]], [0, 3, 4, 6]);
}

const W = 240, H = 320;
// Gambar RGBA: kiri gelap / kanan terang (tepi tegak) di x = ex, atau atas/bawah (tepi mendatar) di y = ey.
function img({ ex, ey, alpha = () => 255 } = {}) {
  const px = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const v = ex !== undefined ? (x < ex ? 20 : 230) : ey !== undefined ? (y < ey ? 20 : 230) : 128;
    const o = 4 * (y * W + x);
    px[o] = px[o + 1] = px[o + 2] = v; px[o + 3] = alpha(x, y);
  }
  return px;
}
// Tambah tekstur agar kamera tidak "kurang detail" tanpa menyentuh area dekat tepi uji.
function withNoise(px) {
  for (let y = 0; y < H; y += 8) for (let x = 0; x < 30; x++) {
    const o = 4 * (y * W + x); px[o] = px[o + 1] = px[o + 2] = 255;
  }
  return px;
}
const run = (camPx) => { const ref = refEdges(img({ ex: 120 }), W, H); let r; for (let i = 0; i < 3; i++) r = classify(ref, camPx, W, H); return { ref, r }; };
const colors = ({ ref }) => new Set(ref.shown);

assert.ok(refEdges(img({ ex: 120 }), W, H).idx.length > 0, 'referensi punya tepi');
assert.deepEqual(colors(run(withNoise(img({ ex: 120 })))), new Set([2]), 'sejajar → hijau');
assert.deepEqual(colors(run(withNoise(img({ ex: 125 })))), new Set([1]), 'geser 5 px → kuning');
assert.deepEqual(colors(run(withNoise(img({ ex: 150 })))), new Set([0]), 'geser 30 px → merah');
// Garis tegak referensi tidak boleh hijau di atas garis mendatar kamera yang memotongnya.
assert.ok(!run(withNoise(img({ ey: 160 }))).ref.shown.includes(2), 'arah beda → tidak hijau');
assert.equal(run(img()).r.camLow, true, 'kamera polos → kurang detail');
// Penghalusan waktu: warna baru butuh 2 analisis berturut-turut.
{
  const ref = refEdges(img({ ex: 120 }), W, H), cam = withNoise(img({ ex: 120 }));
  classify(ref, cam, W, H); assert.equal(ref.shown[0], 0);
  classify(ref, cam, W, H); assert.equal(ref.shown[0], 2);
}
// Garis halus resolusi layar (2×): bentuk dari referensi 480×640, warna dari analisis 240×320.
{
  const HW = 480, HH = 640, hpx = new Uint8ClampedArray(HW * HH * 4);
  for (let y = 0; y < HH; y++) for (let x = 0; x < HW; x++) {
    const o = 4 * (y * HW + x); hpx[o] = hpx[o + 1] = hpx[o + 2] = x < 240 ? 20 : 230; hpx[o + 3] = 255;
  }
  const hi = hiEdges(hpx, HW, HH, W, H);
  assert.ok(hi.idx.length > 0);
  for (let k = 0; k < hi.idx.length; k++) assert.ok(Math.abs((hi.idx[k] % HW) - 240) <= 2, 'garis halus tetap di x=240, tebal ±2 px');
  const ref = refEdges(img({ ex: 120 }), W, H), cam = withNoise(img({ ex: 120 }));
  let r; for (let i = 0; i < 3; i++) r = classify(ref, cam, W, H);
  const out = paint(hi, r.col, HW, HH);
  let green = 0, other = 0;
  for (let i = 0; i < HW * HH; i++) if (out[i * 4 + 3]) (out[i * 4 + 1] === 197 ? green++ : other++);
  assert.ok(green > 0 && other === 0, `garis halus hijau semua (hijau ${green}, lain ${other})`);
}
// Bingkai referensi (area transparan) tidak menjadi tepi.
assert.equal(refEdges(img({ alpha: (x, y) => x > 40 && x < 200 && y > 40 && y < 280 ? 255 : 0 }), W, H).idx.length, 0);

// Spiral: titik akhir busur di dalam bingkai 1 × 1,618 dan busur menyambung (M di awal saja).
{
  const { d } = goldenSpiral();
  const ends = [...d.matchAll(/A[\d.]+,[\d.]+ 0 0 1 ([-\d.e]+),([-\d.e]+)/g)].map(m => [+m[1], +m[2]]);
  assert.equal(ends.length, 10);
  for (const [x, y] of ends) assert.ok(x >= -1e-9 && x <= 1 + 1e-9 && y >= -1e-9 && y <= 1.618 + 1e-9, `${x},${y}`);
  assert.equal((d.match(/M/g) || []).length, 1);
}
console.log('ok');
