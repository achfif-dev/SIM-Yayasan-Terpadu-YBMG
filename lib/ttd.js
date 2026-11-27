// Fungsi murni untuk mengolah foto tanda tangan / stempel (tanpa Firebase & DOM supaya mudah diuji).
// Foto dari HP biasanya berlatar kertas putih/abu-abu. Agar bisa ditempel di atas teks pada PDF,
// latar itu dibuat transparan, lalu gambar dipangkas rapat ke goresan tinta.

export const JENIS_ASET = ['Tanda tangan', 'Stempel'];
export const MAKS_DATA_URL = 700000; // karakter; batas dokumen Firestore ±1 MiB, sisakan ruang untuk field lain

// Ubah piksel terang & tidak berwarna (kertas) menjadi transparan. Tinta (gelap atau berwarna) dipertahankan.
// px = array RGBA (Uint8ClampedArray dari ImageData). ambang 0–255: makin kecil makin banyak yang dihapus.
// lembut = lebar zona peralihan agar tepi goresan tidak bergerigi.
export function hapusLatarPiksel(px, ambang = 200, lembut = 40) {
  const batas = Math.max(1, Number(ambang) || 200);
  const lbr = Math.max(1, Number(lembut) || 40);
  for (let i = 0; i < px.length; i += 4) {
    const m = Math.min(px[i], px[i + 1], px[i + 2]); // kanal terendah: kertas = ketiganya tinggi
    let a = px[i + 3];
    if (m >= batas) a = 0;
    else if (m > batas - lbr) a = Math.min(a, Math.round((255 * (batas - m)) / lbr));
    px[i + 3] = a;
  }
  return px;
}

// Kotak terkecil yang memuat piksel tidak transparan (alpha > minAlpha). null bila gambar kosong.
export function kotakIsi(px, w, h, minAlpha = 12) {
  let x0 = w; let y0 = h; let x1 = -1; let y1 = -1;
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      if (px[(y * w + x) * 4 + 3] > minAlpha) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return null;
  const pad = Math.max(2, Math.round(Math.max(x1 - x0, y1 - y0) * 0.03));
  const X0 = Math.max(0, x0 - pad); const Y0 = Math.max(0, y0 - pad);
  return { x: X0, y: Y0, w: Math.min(w, x1 + pad + 1) - X0, h: Math.min(h, y1 + pad + 1) - Y0 };
}

// Skala (w,h) agar muat di kotak maxW × maxH tanpa mengubah perbandingan.
export function muatKotak(w, h, maxW, maxH) {
  if (!(w > 0) || !(h > 0)) return { w: 0, h: 0 };
  const sk = Math.min(maxW / w, maxH / h);
  return { w: w * sk, h: h * sk };
}
