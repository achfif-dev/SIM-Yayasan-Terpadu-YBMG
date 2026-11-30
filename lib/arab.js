// Teks Arab di PDF. jsPDF tidak bisa menyambung huruf Arab (tanpa pembentukan huruf & tanpa harakat), jadi setiap potongan Arab
// digambar oleh canvas browser (yang membentuk huruf dengan benar) lalu ditempel sebagai gambar PNG transparan.
// Konsekuensi: teks Arab di PDF berupa gambar (tidak bisa diseleksi/dicari), tetapi tampilannya benar. Teks Latin tetap teks asli.
// Bagian atas file = fungsi murni (diuji di tests/arab.test.js); bagian bawah = canvas & pemuat font (hanya jalan di browser).
export const RE_ARAB = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
const RE_NETRAL = /^[^\p{L}\p{N}]+$/u; // kata yang hanya berisi tanda baca: "-", "(", "/" dst.
export const punyaArab = (s) => RE_ARAB.test(String(s ?? ''));

// Karakter yang boleh masuk PDF bila jalur Arab aktif: Latin-1 + tanda baca umum + blok Arab + penanda arah/ZWNJ
// eslint-disable-next-line no-control-regex
export const bersihArab = (s) => String(s ?? '').replace(/[^\u0009\u000A\u0020-\u007E\u00A0-\u00FF\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u2026\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF\u200C-\u200F]/g, '');

// Tanda baca Latin yang menempel di tepi kata Arab ("ﷺ," atau "(وَمَا") dipisah jadi kata Latin tersendiri (rapat = tanpa spasi),
// kalau tidak, canvas (arah RTL) menaruhnya di sisi yang salah: koma jatuh di depan, bukan di belakang, rangkaian Arab.
const RE_TEPI = /^([.,;:!?()[\]{}"'\u201C\u201D\u2018\u2019\u2026\-\u2013\u2014/]*)([\s\S]*?)([.,;:!?()[\]{}"'\u201C\u201D\u2018\u2019\u2026\-\u2013\u2014/]*)$/;

// "السلام عليكم Wr. Wb." → [{t, arab, rapat}, ...]; tanda baca tunggal di antara dua kata Arab ikut Arab (satu rangkaian)
export function tandaiKata(baris) {
  const kata = [];
  String(baris ?? '').split(/\s+/).filter(Boolean).forEach((t) => {
    const m = RE_ARAB.test(t) ? RE_TEPI.exec(t) : null;
    if (m && m[2] && RE_ARAB.test(m[2]) && (m[1] || m[3])) {
      if (m[1]) kata.push({ t: m[1], arab: false, rapat: false });
      kata.push({ t: m[2], arab: true, rapat: !!m[1] });
      if (m[3]) kata.push({ t: m[3], arab: false, rapat: true });
    } else kata.push({ t, arab: RE_ARAB.test(t), rapat: false });
  });
  kata.forEach((k, i) => {
    if (!k.arab && RE_NETRAL.test(k.t) && kata[i - 1]?.arab && kata[i + 1] && RE_ARAB.test(kata[i + 1].t)) k.arab = true;
  });
  return kata;
}

// Arah dasar baris: ditentukan kata bermakna pertama (kata tanda baca saja dilewati)
export const arahRtl = (kata) => !!kata.find((k) => !RE_NETRAL.test(k.t))?.arab;

// Kata berurutan dengan jenis sama digabung jadi satu segmen: [{arab, teks, rapat}] (rapat = menempel ke segmen sebelumnya tanpa spasi)
export function segmen(kata) {
  const out = [];
  kata.forEach((k) => {
    const akhir = out[out.length - 1];
    if (akhir && akhir.arab === k.arab) akhir.teks += `${k.rapat ? '' : ' '}${k.t}`;
    else out.push({ arab: k.arab, teks: k.t, rapat: !!k.rapat });
  });
  return out;
}

// Jarak antara segmen ke-i dan tetangga logis sebelumnya
export const celah = (seg, spasi) => (seg.rapat ? 0 : spasi);

// ukur = { latin(teks)→mm, arab(teks)→mm, spasi→mm }. Mengembalikan [{segmen:[{arab,teks,w}], w}] per baris visual.
export function susunBaris(kata, lebar, ukur) {
  const hitung = (daftar) => {
    const s = segmen(daftar).map((g) => ({ ...g, w: g.arab ? ukur.arab(g.teks) : ukur.latin(g.teks) }));
    return { segmen: s, w: s.reduce((a, g, i) => a + g.w + (i > 0 ? celah(g, ukur.spasi) : 0), 0) };
  };
  const out = [];
  let cur = [];
  kata.forEach((k) => {
    const coba = [...cur, k];
    if (cur.length && hitung(coba).w > lebar) { out.push(cur); cur = [k]; } else cur = coba;
  });
  if (cur.length) out.push(cur);
  return out.map(hitung);
}

// ---------- Canvas & pemuat font (browser) ----------
const MM_PT = 0.3528;
const PX_MM = 14; // ±356 dpi: tajam saat dicetak, berkas PNG tetap kecil
const NAIK = 1.05; // ruang di atas garis dasar (× ukuran huruf Arab): harakat & huruf tinggi
const TURUN = 0.75; // ruang di bawah garis dasar: titik & harakat bawah

const fontMuat = new Map();
// Memuat Regular+Bold font Arab ke document.fonts (sekali per sesi). Gagal → galat jelas, bukan huruf Arab yang rusak.
export function muatFontArab(f, urlFn) {
  if (!fontMuat.has(f.id)) {
    fontMuat.set(f.id, Promise.all([['regular', '400'], ['bold', '700']].map(async ([gaya, bobot]) => {
      const ff = new window.FontFace(f.keluarga, `url(${urlFn(f, gaya)})`, { weight: bobot });
      await ff.load();
      document.fonts.add(ff);
    })).catch((e) => {
      fontMuat.delete(f.id);
      throw new Error(`Font Arab ${f.label} gagal dimuat (${e?.message || e}). Periksa koneksi internet lalu coba lagi, atau pilih font Arab lain.`);
    }));
  }
  return fontMuat.get(f.id);
}

// Ukuran dalam mm; pt = ukuran huruf Arab. Hasil gambar disimpan (cache) per teks/gaya/ukuran/warna.
export function buatPenggambar(f, { buatCanvas = () => document.createElement('canvas') } = {}) {
  const cache = new Map();
  const ctxUkur = buatCanvas().getContext('2d');
  const set = (ctx, tebal, px) => { ctx.font = `${tebal ? 700 : 400} ${px}px "${f.keluarga}"`; ctx.direction = 'rtl'; };
  const ukur = (teks, tebal, pt) => { set(ctxUkur, tebal, pt * MM_PT * PX_MM); return ctxUkur.measureText(teks).width / PX_MM; };
  const gambar = (teks, tebal, pt, warna = [0, 0, 0]) => {
    const kunci = `${f.id}|${tebal ? 1 : 0}|${pt}|${warna.join(',')}|${teks}`;
    if (cache.has(kunci)) return cache.get(kunci);
    const px = pt * MM_PT * PX_MM;
    const c = buatCanvas();
    const pad = 2;
    const probe = c.getContext('2d');
    set(probe, tebal, px);
    const lebarPx = Math.ceil(probe.measureText(teks).width) + 2 * pad;
    c.width = lebarPx;
    c.height = Math.ceil((NAIK + TURUN) * px);
    const ctx = c.getContext('2d'); // ukuran canvas direset → pengaturan font perlu dipasang ulang
    set(ctx, tebal, px);
    ctx.fillStyle = `rgb(${warna.join(',')})`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(teks, lebarPx - pad, NAIK * px);
    const hasil = { data: c.toDataURL('image/png'), kunci, w: c.width / PX_MM, h: c.height / PX_MM, dasar: (NAIK * px) / PX_MM };
    cache.set(kunci, hasil);
    return hasil;
  };
  return { ukur, gambar, tinggiEm: NAIK + TURUN };
}
