// Pembuat PDF (jsPDF, dimuat saat dibutuhkan saja): susunan panitia, laporan pertanggungjawaban, ucapan terima kasih.
// Font bawaan PDF hanya mendukung huruf Latin; karakter lain (mis. Arab) dibuang agar tidak menjadi karakter rusak.
import { fmtTanggal, periodLabel } from './laporan';
import { kelompokSeksi, namaJabatan, rentangTanggal, rupiah, terbilang, tglHariIni, tglPanjang, tujuanUcapan } from './kegiatan';
import { dataKop, hariTanggal, kopHilang, penerimaFinal, rincianBaris } from './undangan';
import { MAKS_PENANDA, barisRincian, blokTerisi, butirDaftar, dataKopSurat, kopSuratHilang, namaSurat, penanda } from './surat';
import { hadirDari, judulKeputusanPanitia, waktuRapat } from './notulen';
import { muatKotak } from './ttd';
import { GAYA_FONT, cariFont, ukuranFont, urlFont } from './fontSurat';
import { marginDokumen, ukuranDokumen } from './ukuranSurat';
import { kertasDokumen } from './kertas';
import { cariFontArab, urlFontArab } from './fontArab';
import { arahRtl, bersihArab, buatPenggambar, celah, muatFontArab, punyaArab, susunBaris, tandaiKata } from './arab';

const HIJAU = [4, 120, 87];
const MUDA = [209, 250, 229];
const ABU = [243, 244, 246];
// eslint-disable-next-line no-control-regex
const bersih = (s) => String(s ?? '').replace(/[^\u0009\u000A\u0020-\u007E\u00A0-\u00FF\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u2026]/g, '');

async function kelasPdf() {
  const m = await import('jspdf');
  return m.jsPDF || m.default;
}

// Logo → PNG (jsPDF tidak membaca WebP). Gagal/lambat → tanpa logo.
export async function muatLogo(url) {
  if (!url) return null;
  try {
    let u = url;
    if (/res\.cloudinary\.com/.test(u) && u.includes('/upload/') && !/\/upload\/[^/]*(f_|w_)/.test(u)) u = u.replace('/upload/', '/upload/f_png,w_240/');
    const img = await Promise.race([
      new Promise((res, rej) => { const i = new window.Image(); i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = rej; i.src = u; }),
      new Promise((_, rej) => { setTimeout(() => rej(new Error('lambat')), 6000); }),
    ]);
    const sk = Math.min(1, 300 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * sk));
    c.height = Math.max(1, Math.round(img.naturalHeight * sk));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return { data: c.toDataURL('image/png'), w: c.width, h: c.height };
  } catch (e) { return null; }
}

// Font TTF ditanam hanya untuk Surat & Undangan (pilihan `fontSurat`). Berkas diunduh sekali per sesi lalu disimpan di memori.
const cacheFont = new Map();
function muatBerkasFont(url) {
  if (!cacheFont.has(url)) {
    cacheFont.set(url, fetch(url).then(async (r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const b = new Uint8Array(await r.arrayBuffer());
      let teks = '';
      for (let i = 0; i < b.length; i += 0x8000) teks += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
      return btoa(teks);
    }).catch((e) => { cacheFont.delete(url); throw e; }));
  }
  return cacheFont.get(url);
}

// Mendaftarkan font pilihan ke dokumen; mengembalikan nama keluarga untuk setFont().
// Gagal dimuat → galat yang jelas (bukan diam-diam kembali ke Helvetica: surat resmi bisa tercetak dengan font yang salah tanpa disadari).
async function pasangFont(doc, id) {
  const f = cariFont(id);
  if (!f.tanam) return f.keluarga;
  try {
    await Promise.all(GAYA_FONT.map(async ([gaya, akhiran]) => {
      const nama = `${f.berkas}-${akhiran}.ttf`;
      doc.addFileToVFS(nama, await muatBerkasFont(urlFont(f, akhiran)));
      doc.addFont(nama, f.keluarga, gaya);
    }));
  } catch (e) {
    throw new Error(`Font ${f.label} gagal dimuat (${e.message}). Periksa koneksi internet lalu coba lagi, atau pilih font bawaan.`);
  }
  return f.keluarga;
}

// Menyiapkan jalur teks Arab bila ada huruf Arab di data dokumen (memuat font Arab + canvas). Tanpa huruf Arab → null (tanpa biaya).
async function siapkanArab(data, idFont) {
  if (!punyaArab(JSON.stringify(data))) return null;
  const f = cariFontArab(idFont);
  await muatFontArab(f, urlFontArab);
  return { f, gb: buatPenggambar(f) };
}

class Kertas {
  // tepi (opsional) = { kiri, kanan, atas, bawah } dalam mm untuk margin tidak simetris (surat/undangan A4);
  // tanpa tepi → margin simetris `margin` seperti semula (dokumen lain tidak berubah).
  constructor(doc, margin = 15, tepi = null) {
    this.d = doc;
    this.fam = 'helvetica';
    this.arab = null; // { f, gb } dari siapkanArab(); bila terisi, teks() memakai jalur Arab untuk baris yang memuat huruf Arab
    this.m = tepi ? tepi.kiri : margin; // tepi KIRI (semua x awal teks memakai ini)
    this.kanan = tepi ? tepi.kanan : margin;
    this.atas = tepi ? tepi.atas : margin;
    this.bawah = tepi ? tepi.bawah : margin;
    this.cadangBawah = tepi ? 0 : 6; // margin lama menyisakan 6 mm ekstra untuk nomor halaman; margin ketentuan = batas persis
    this.W = doc.internal.pageSize.getWidth();
    this.H = doc.internal.pageSize.getHeight();
    this.y = this.atas;
  }

  get lebar() { return this.W - this.m - this.kanan; }

  get tengah() { return this.m + this.lebar / 2; } // tengah area tulis (bukan tengah kertas)

  ruang(h) {
    if (this.y + h > this.H - this.bawah - this.cadangBawah) { this.d.addPage(); this.y = this.atas; return true; }
    return false;
  }

  font(size, style = 'normal') { this.d.setFont(this.fam, style); this.d.setFontSize(size); }

  // Baris yang memuat huruf Arab: potongan Arab = gambar dari canvas (huruf menyambung, harakat benar), potongan Latin = teks biasa.
  // Urutan visual mengikuti arah dasar baris (kata bermakna pertama): baris Arab murni rata kanan kecuali align 'center'.
  teksArab(str, { size = 10, style = 'normal', align = 'left', x, lebar, gap = 1.5, warna = [0, 0, 0] } = {}) {
    const { f, gb } = this.arab;
    const d = this.d;
    this.font(size, style);
    d.setTextColor(...warna);
    const tebal = style === 'bold' || style === 'bolditalic';
    const sa = Math.round(size * f.skala * 10) / 10; // ukuran huruf Arab (pt)
    const mm = size * 0.3528;
    const samm = sa * 0.3528;
    const lh = mm * 1.3;
    const L = lebar ?? this.lebar;
    const ukur = { latin: (t) => d.getTextWidth(t), arab: (t) => gb.ukur(t, tebal, sa), spasi: d.getTextWidth(' ') };
    String(str ?? '').split(/\r?\n/).forEach((logis) => {
      const kata = tandaiKata(bersihArab(logis));
      if (!kata.length) { this.ruang(lh); this.y += lh; return; }
      const rtl = arahRtl(kata);
      const murniArab = kata.every((k) => k.arab);
      susunBaris(kata, L, ukur).forEach((b) => {
        const adaArab = b.segmen.some((g) => g.arab);
        const tinggi = adaArab ? Math.max(lh, samm * gb.tinggiEm * 0.82) : lh;
        this.ruang(tinggi);
        const dasar = this.y + (adaArab ? Math.max(mm * 0.85, samm * 0.95) : mm * 0.85);
        let xc;
        if (align === 'center') xc = this.tengah - b.w / 2;
        else if (align === 'right' || (align === 'left' && murniArab && rtl)) xc = (align === 'right' ? this.m + this.lebar : (x ?? this.m) + L) - b.w;
        else xc = x ?? this.m;
        const urut = b.segmen.map((_, i) => i);
        if (rtl) urut.reverse();
        urut.forEach((i, n) => {
          const g = b.segmen[i];
          if (g.arab) {
            const im = gb.gambar(g.teks, tebal, sa, warna);
            d.addImage(im.data, 'PNG', xc, dasar - im.dasar, im.w, im.h, im.kunci, 'FAST');
          } else {
            d.text(g.teks, xc, dasar);
          }
          // celah ditentukan segmen yang LEBIH AKHIR secara logis: pada baris RTL itu segmen ini, pada baris LTR itu tetangga berikutnya
          if (n < urut.length - 1) xc += g.w + celah(rtl ? g : b.segmen[urut[n + 1]], ukur.spasi);
        });
        this.y += tinggi;
      });
    });
    this.y += gap;
    d.setTextColor(0, 0, 0);
  }

  teks(str, opsi = {}) {
    if (this.arab && punyaArab(str)) { this.teksArab(str, opsi); return; }
    this.teksLatin(str, opsi);
  }

  teksLatin(str, { size = 10, style = 'normal', align = 'left', x, lebar, gap = 1.5, warna = [0, 0, 0] } = {}) {
    this.font(size, style);
    this.d.setTextColor(...warna);
    const lh = size * 0.3528 * 1.3;
    const baris = this.d.splitTextToSize(bersih(str), lebar ?? this.lebar);
    baris.forEach((b) => {
      this.ruang(lh);
      const px = align === 'center' ? this.tengah : align === 'right' ? this.m + this.lebar : (x ?? this.m);
      this.d.text(b, px, this.y + size * 0.3528 * 0.85, { align });
      this.y += lh;
    });
    this.y += gap;
    this.d.setTextColor(0, 0, 0);
  }

  judul(str) { this.ruang(14); this.y += 2; this.teks(str, { size: 11, style: 'bold', warna: HIJAU, gap: 1.5 }); }

  garis(tebal = 0.3) {
    this.d.setDrawColor(0, 0, 0);
    this.d.setLineWidth(tebal);
    this.d.line(this.m, this.y, this.W - this.kanan, this.y);
    this.y += 1.5;
  }

  // Sinkron (tidak ada await di dalamnya): aman dipanggil dari fungsi sinkron seperti suratSatu/kartuSatu
  // ukuran = { nama, info } dalam pt (bawaan 14 / 8,5 → dokumen lain tidak berubah)
  kop(profil, logo, { nama = 14, info = 8.5 } = {}) {
    const x0 = this.m;
    const tinggi = 18;
    let tx = x0;
    let lw = this.lebar;
    if (logo) {
      const sk = Math.min(tinggi / logo.h, 24 / logo.w);
      this.d.addImage(logo.data, 'PNG', x0, this.y, logo.w * sk, logo.h * sk);
      tx = x0 + 26;
      lw = this.lebar - 26;
    }
    const yAwal = this.y;
    this.y = yAwal + 1;
    const panitia = (profil.kopBaris || []).length > 0 || !!profil.sekretariat; // kop panitia: teks di tengah halaman, logo di kiri
    const opsi = panitia ? { align: 'center', lebar: logo ? this.lebar - 52 : this.lebar } : { align: logo ? 'left' : 'center', x: logo ? tx : undefined, lebar: lw };
    this.teks(profil.namaYayasan || 'Yayasan', { size: nama, style: 'bold', warna: panitia ? [0, 0, 0] : HIJAU, gap: 0.3, ...opsi });
    // Kop panitia (format surat): baris acara & lokasi berhuruf biasa di bawah judul, lalu kotak sekretariat
    (profil.kopBaris || []).forEach((b) => this.teks(b, { size: Math.max(info, nama - 2), gap: 0.3, ...opsi }));
    if (profil.statusHukum) this.teks(profil.statusHukum, { size: info, style: 'italic', gap: 0.3, ...opsi });
    const kontak = [profil.alamat, [profil.telepon, profil.email].filter(Boolean).join(' · ')].filter(Boolean).join('\n');
    if (kontak) this.teks(kontak, { size: info, gap: 0.3, ...opsi });
    this.y = Math.max(this.y, yAwal + tinggi) + 1.5;
    if (profil.sekretariat) {
      const lh = info * 0.3528 * 1.3;
      this.font(info, 'normal');
      const baris = this.d.splitTextToSize(bersih(profil.sekretariat), this.lebar - 4);
      const h = baris.length * lh + 3;
      this.ruang(h + 4);
      this.d.setDrawColor(0, 0, 0);
      this.d.setLineWidth(0.3);
      this.d.rect(this.m, this.y, this.lebar, h);
      this.y += 1.5;
      this.teks(profil.sekretariat, { size: info, align: 'center', lebar: this.lebar - 4, gap: 0 });
      this.y += 1.5 + 2;
    } else {
      this.garis(0.8);
      this.garis(0.2);
    }
    this.y += 3;
  }

  // kolom: [{judul, w, align}]; baris: array sel | {cells, tebal, fill} | {span:'teks'}
  tabel(kolom, baris, { size = 8.5 } = {}) {
    const tot = kolom.reduce((a, c) => a + c.w, 0);
    const lk = kolom.map((c) => (c.w / tot) * this.lebar);
    const lh = size * 0.3528 * 1.25;
    const pad = 1.4;
    const d = this.d;
    const gambarBaris = (cells, { tebal = false, fill = null, header = false } = {}) => {
      this.font(size, tebal || header ? 'bold' : 'normal');
      const pecah = cells.map((c, i) => d.splitTextToSize(bersih(c), lk[i] - 2 * pad));
      const h = Math.max(...pecah.map((p) => p.length)) * lh + 2 * pad;
      return { pecah, h, tebal, fill, header };
    };
    const cetak = (r) => {
      let x = this.m;
      d.setLineWidth(0.2);
      d.setDrawColor(120, 120, 120);
      r.pecah.forEach((p, i) => {
        if (r.fill) { d.setFillColor(...r.fill); d.rect(x, this.y, lk[i], r.h, 'FD'); } else d.rect(x, this.y, lk[i], r.h);
        this.font(size, r.tebal || r.header ? 'bold' : 'normal');
        const al = kolom[i].align || 'left';
        p.forEach((b, j) => {
          const ty = this.y + pad + j * lh + size * 0.3528 * 0.85;
          if (al === 'right') d.text(b, x + lk[i] - pad, ty, { align: 'right' });
          else if (al === 'center') d.text(b, x + lk[i] / 2, ty, { align: 'center' });
          else d.text(b, x + pad, ty);
        });
        x += lk[i];
      });
      this.y += r.h;
    };
    const kepala = gambarBaris(kolom.map((c) => c.judul), { header: true, fill: MUDA });
    this.ruang(kepala.h + 8);
    cetak(kepala);
    baris.forEach((b) => {
      let r;
      if (b && b.span !== undefined) {
        this.font(size, 'bold');
        const p = d.splitTextToSize(bersih(b.span), this.lebar - 2 * pad);
        r = { span: true, pecah: [p], h: p.length * lh + 2 * pad };
        if (this.y + r.h > this.H - this.m - 6) { d.addPage(); this.y = this.m; cetak(kepala); }
        d.setLineWidth(0.2); d.setDrawColor(120, 120, 120); d.setFillColor(...ABU);
        d.rect(this.m, this.y, this.lebar, r.h, 'FD');
        this.font(size, 'bold');
        p.forEach((t, j) => d.text(t, this.m + pad, this.y + pad + j * lh + size * 0.3528 * 0.85));
        this.y += r.h;
        return;
      }
      const cells = Array.isArray(b) ? b : b.cells;
      r = gambarBaris(cells, Array.isArray(b) ? {} : { tebal: b.tebal, fill: b.fill });
      if (this.y + r.h > this.H - this.m - 6) { d.addPage(); this.y = this.m; cetak(kepala); }
      cetak(r);
    });
    this.y += 3;
  }

  // Gambar tanda tangan/stempel (PNG transparan) di tengah cx, muat dalam kotak maxW × maxH.
  gambarTanda(img, cx, y, maxW, maxH) {
    if (!img?.data) return;
    const { w, h } = muatKotak(img.w, img.h, maxW, maxH);
    if (w > 0 && h > 0) this.d.addImage(img.data, 'PNG', cx - w / 2, y, w, h, undefined, 'FAST');
  }

  // Blok penandatangan: [atas] [tanggal] jabatan, ruang tanda tangan (+ stempel), ( nama ). Mengembalikan y paling bawah.
  // ttd/stempel = {data,w,h} atau null. Stempel digeser ke kiri agar sebagian menimpa tanda tangan, seperti stempel asli.
  // size = ukuran huruf pt (10 = tampilan lama); jarak antarbaris ikut membesar/mengecil sebanding.
  blokTtd({ cx, y, jabatan = '', nama = '', atas = '', tanggal = '', ttd = null, stempel = null, lebar = 62, tinggi = 22, kurung = true, size = 10 }) {
    const d = this.d;
    const sk = size / 10;
    let yy = y;
    const baris = (str, style = 'normal') => {
      this.font(size, style);
      d.setTextColor(0, 0, 0);
      d.splitTextToSize(bersih(str), lebar).forEach((b) => { d.text(b, cx, yy + 3.5 * sk, { align: 'center' }); yy += 4.6 * sk; });
    };
    if (tanggal) baris(tanggal);
    if (atas) baris(atas);
    if (jabatan) baris(jabatan);
    const ruangTtd = yy;
    if (stempel) { const sz = Math.min(26, tinggi + 3); this.gambarTanda(stempel, cx - lebar * 0.2, ruangTtd - 1.5, sz, sz); }
    if (ttd) this.gambarTanda(ttd, cx, ruangTtd + 0.5, 38, tinggi - 1);
    yy += tinggi;
    this.font(size, 'bold');
    const tampil = nama ? (kurung ? `( ${bersih(nama)} )` : bersih(nama)) : '( .......................... )';
    d.text(tampil, cx, yy + 3.5 * sk, { align: 'center' });
    return yy + 8 * Math.max(1, sk);
  }

  nomorHalaman(kiri = '') {
    const n = this.d.getNumberOfPages();
    for (let i = 1; i <= n; i += 1) {
      this.d.setPage(i);
      this.font(8);
      this.d.setTextColor(110, 110, 110);
      if (kiri) this.d.text(bersih(kiri), this.m, this.H - 8);
      this.d.text(`Halaman ${i} / ${n}`, this.W - this.kanan, this.H - 8, { align: 'right' });
    }
    this.d.setTextColor(0, 0, 0);
  }
}

const hasil = (doc, nama) => ({ blob: doc.output('blob'), nama });
// Stempel hanya dipasang pada slot yang dipilih (atau semua slot bila 'semua'); tanda = hasil siapkanTanda() di lib/aset.js
const stempelUntuk = (tanda, slot) => (tanda?.stempel && (tanda.stempelDi === slot || tanda.stempelDi === 'semua') ? tanda.stempel : null);

// ---------- Susunan panitia ----------
export async function pdfStruktur({ profil, k, tanda = {} }) {
  const JsPDF = await kelasPdf();
  const doc = new JsPDF({ unit: 'mm', format: 'a4' });
  const p = new Kertas(doc);
  await p.kop(profil, await muatLogo(profil.logoUrl));
  p.teks('SUSUNAN KEPANITIAAN', { size: 13, style: 'bold', align: 'center', gap: 0.5 });
  p.teks(String(k.nama || '').toUpperCase(), { size: 12, style: 'bold', align: 'center', gap: 0.5 });
  p.teks([rentangTanggal(k.tanggal, k.tanggalSelesai), k.lokasi].filter(Boolean).join(' · '), { size: 9.5, align: 'center', gap: 4 });
  const baris = [];
  let no = 0;
  kelompokSeksi(k.struktur, true).forEach((g) => {
    baris.push({ span: g.seksi });
    g.anggota.forEach((r) => { no += 1; baris.push([String(no), r.jabatan, r.nama]); });
  });
  if (!baris.length) p.teks('Susunan panitia belum diisi.', { size: 10 });
  else p.tabel([{ judul: 'No', w: 10, align: 'center' }, { judul: 'Jabatan', w: 70 }, { judul: 'Nama', w: 100 }], baris, { size: 9.5 });
  const ketua = namaJabatan(k.struktur, /^ketua(\s+panitia)?$/i) || tanda.ketua?.nama || '';
  p.ruang(55);
  p.y += 4;
  p.blokTtd({ cx: p.m + p.lebar - 32, y: p.y, tanggal: tglPanjang(tglHariIni()), jabatan: 'Ketua Panitia', nama: ketua, ttd: tanda.ketua, stempel: stempelUntuk(tanda, 'ketua') });
  p.nomorHalaman(profil.namaYayasan || '');
  return hasil(doc, `susunan-panitia-${(k.nama || 'kegiatan').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}.pdf`);
}

// ---------- Laporan pertanggungjawaban ----------
export async function pdfLPJ({ profil, k, h, link = '', tanda = {} }) {
  const JsPDF = await kelasPdf();
  const doc = new JsPDF({ unit: 'mm', format: 'a4' });
  const p = new Kertas(doc);
  await p.kop(profil, await muatLogo(profil.logoUrl));
  p.teks('LAPORAN PERTANGGUNGJAWABAN KEUANGAN', { size: 13, style: 'bold', align: 'center', gap: 0.5 });
  p.teks(String(k.nama || '').toUpperCase(), { size: 12, style: 'bold', align: 'center', gap: 0.5 });
  p.teks([rentangTanggal(k.tanggal, k.tanggalSelesai), k.lokasi].filter(Boolean).join(' · '), { size: 9.5, align: 'center', gap: 3 });

  p.judul('A. Ringkasan Keuangan');
  p.tabel([{ judul: 'Uraian', w: 110 }, { judul: 'Jumlah', w: 70, align: 'right' }], [
    ['Total pemasukan', rupiah(h.masuk)],
    ['Total pengeluaran', rupiah(h.keluar)],
    { cells: ['Sisa dana', rupiah(h.saldo)], tebal: true, fill: ABU },
  ], { size: 9.5 });

  if (h.rabTotal > 0) {
    p.judul('B. Anggaran (RAB) dan Realisasi');
    const baris = h.perKategori.map((x) => [x.kategori, rupiah(x.anggaran), rupiah(x.total), rupiah(x.selisih)]);
    baris.push({ cells: ['Jumlah', rupiah(h.rabTotal), rupiah(h.keluar), rupiah(h.rabTotal - h.keluar)], tebal: true, fill: ABU });
    p.tabel([{ judul: 'Kategori', w: 70 }, { judul: 'Anggaran', w: 36, align: 'right' }, { judul: 'Realisasi', w: 36, align: 'right' }, { judul: 'Selisih', w: 36, align: 'right' }], baris);
  }

  const hurufPemasukan = h.rabTotal > 0 ? 'C' : 'B';
  p.judul(`${hurufPemasukan}. Rincian Pemasukan`);
  if (!h.masukRows.length) p.teks('Belum ada pemasukan.', { size: 9.5 });
  else {
    const baris = h.masukRows.map((x, i) => [String(i + 1), tglPanjang(x.tanggal), `${x.sumber || '-'}${x.keterangan ? ` (${x.keterangan})` : ''}`, x.jenis || '-', rupiah(x.jumlah)]);
    baris.push({ cells: ['', '', 'Total pemasukan', '', rupiah(h.masuk)], tebal: true, fill: ABU });
    p.tabel([{ judul: 'No', w: 9, align: 'center' }, { judul: 'Tanggal', w: 30 }, { judul: 'Sumber / Penyumbang', w: 74 }, { judul: 'Jenis', w: 27 }, { judul: 'Jumlah', w: 34, align: 'right' }], baris);
  }

  p.judul(`${h.rabTotal > 0 ? 'D' : 'C'}. Rincian Pengeluaran`);
  const kel = h.perKategori.filter((x) => x.rows.length);
  if (!kel.length) p.teks('Belum ada pengeluaran.', { size: 9.5 });
  else {
    const baris = [];
    let no = 0;
    kel.forEach((g) => {
      baris.push({ span: `${g.kategori} — ${rupiah(g.total)}` });
      g.rows.forEach((x) => {
        no += 1;
        const qty = Number(x.qty) > 0 && Number(x.harga) > 0 ? `${x.qty} ${x.satuan || ''}`.trim() : '';
        baris.push([String(no), tglPanjang(x.tanggal), `${x.uraian || '-'}${x.seksi ? ` [${x.seksi}]` : ''}${x.bukti ? ' *' : ''}`, qty, Number(x.harga) > 0 ? rupiah(x.harga) : '', rupiah(x.jumlah)]);
      });
    });
    baris.push({ cells: ['', '', 'Total pengeluaran', '', '', rupiah(h.keluar)], tebal: true, fill: ABU });
    p.tabel([{ judul: 'No', w: 8, align: 'center' }, { judul: 'Tanggal', w: 27 }, { judul: 'Uraian', w: 62 }, { judul: 'Jumlah Barang', w: 24 }, { judul: 'Harga Satuan', w: 26, align: 'right' }, { judul: 'Jumlah', w: 28, align: 'right' }], baris, { size: 8 });
    if (h.keluarRows.some((x) => x.bukti)) p.teks('* = ada bukti nota/kwitansi yang disimpan oleh bendahara.', { size: 8, gap: 2 });
  }

  const struktur = kelompokSeksi(k.struktur, true);
  let huruf = h.rabTotal > 0 ? 'E' : 'D';
  if (struktur.length) {
    p.judul(`${huruf}. Susunan Panitia`);
    struktur.forEach((g) => p.teks(`${g.seksi}: ${g.anggota.map((r) => `${r.nama} (${r.jabatan})`).join(', ')}`, { size: 9, gap: 1 }));
    huruf = String.fromCharCode(huruf.charCodeAt(0) + 1);
  }

  p.judul(`${huruf}. Penutup`);
  const sisa = h.saldo !== 0 && k.sisaDisposisi ? ` Sisa dana sebesar ${rupiah(h.saldo)}: ${String(k.sisaDisposisi).toLowerCase()}.` : '';
  p.teks(`${k.penutup || 'Demikian laporan pertanggungjawaban keuangan ini kami susun dengan sebenarnya. Semoga Allah SWT membalas kebaikan para penyumbang dan seluruh pihak yang telah membantu terselenggaranya kegiatan ini. Jazakumullahu khairan katsiran.'}${sisa}`, { size: 9.5 });
  if (link) p.teks(`Rincian dapat dilihat di: ${link}`, { size: 8.5, warna: HIJAU });

  const ketua = namaJabatan(k.struktur, /^ketua(\s+panitia)?$/i) || tanda.ketua?.nama || '';
  const bendahara = namaJabatan(k.struktur, /bendahara/i) || tanda.bendahara?.nama || '';
  p.ruang(85);
  p.y += 3;
  p.teks(tglPanjang(tglHariIni()), { align: 'right', gap: 3 });
  const y0 = p.y;
  const b1 = p.blokTtd({ cx: p.m + p.lebar * 0.25, y: y0, jabatan: 'Bendahara,', nama: bendahara, ttd: tanda.bendahara, stempel: stempelUntuk(tanda, 'bendahara') });
  const b2 = p.blokTtd({ cx: p.m + p.lebar * 0.75, y: y0, jabatan: 'Ketua Panitia,', nama: ketua, ttd: tanda.ketua, stempel: stempelUntuk(tanda, 'ketua') });
  p.y = Math.max(b1, b2) + 2;
  p.ruang(48);
  p.blokTtd({ cx: p.W / 2, y: p.y, atas: 'Mengetahui,', jabatan: k.mengetahuiJabatan || 'Ketua Yayasan', nama: k.mengetahuiNama || tanda.mengetahui?.nama || '', ttd: tanda.mengetahui, stempel: stempelUntuk(tanda, 'mengetahui'), tinggi: 22 });
  p.nomorHalaman(profil.namaYayasan || '');
  return hasil(doc, `lpj-${(k.nama || 'kegiatan').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}.pdf`);
}

// ---------- Ucapan terima kasih (A5 mendatar, enak dibaca di layar HP) ----------
export async function pdfTerimaKasih({ profil, d: don, ttd = '', tanda = {} }) {
  const JsPDF = await kelasPdf();
  const doc = new JsPDF({ orientation: 'landscape', unit: 'mm', format: 'a5' });
  const p = new Kertas(doc, 16);
  doc.setDrawColor(...HIJAU);
  doc.setLineWidth(1.2);
  doc.rect(6, 6, p.W - 12, p.H - 12);
  doc.setLineWidth(0.3);
  doc.rect(8.5, 8.5, p.W - 17, p.H - 17);
  const logo = await muatLogo(profil.logoUrl);
  p.y = 14;
  if (logo) {
    const sk = Math.min(14 / logo.h, 22 / logo.w);
    doc.addImage(logo.data, 'PNG', (p.W - logo.w * sk) / 2, p.y, logo.w * sk, logo.h * sk);
    p.y += logo.h * sk + 2;
  }
  p.teks(profil.namaYayasan || 'Yayasan', { size: 13, style: 'bold', align: 'center', warna: HIJAU, gap: 0.3 });
  if (profil.statusHukum) p.teks(profil.statusHukum, { size: 8, style: 'italic', align: 'center', gap: 0.3 });
  const kontak = [profil.alamat, profil.telepon].filter(Boolean).join(' · ');
  if (kontak) p.teks(kontak, { size: 8, align: 'center', gap: 2 });
  p.teks('UCAPAN TERIMA KASIH', { size: 18, style: 'bold', align: 'center', warna: HIJAU, gap: 1 });
  p.teks('Jazakumullahu khairan katsiran', { size: 10, style: 'italic', align: 'center', gap: 2 });
  p.teks('Disampaikan kepada Bapak/Ibu', { size: 9.5, align: 'center', gap: 0.5 });
  p.teks(don.nama, { size: 17, style: 'bold', align: 'center', gap: 2 });
  const jenis = String(don.jenis || 'infaq').toLowerCase();
  const untuk = tujuanUcapan(don.tujuan, profil.namaYayasan);
  p.teks(`atas ${jenis} sebesar ${rupiah(don.jumlah)} (${terbilang(don.jumlah)})${untuk}, yang kami terima pada ${tglPanjang(don.tanggal)}. Semoga Allah SWT menerima amal kebaikan Bapak/Ibu, membalasnya dengan pahala yang berlipat ganda, melapangkan rezeki, dan memberkahi keluarga. Aamiin.`, { size: 10, align: 'center', gap: 2, x: p.m + 8, lebar: p.lebar - 16 });
  if (don.pesan) p.teks(don.pesan, { size: 9.5, style: 'italic', align: 'center', gap: 2, x: p.m + 8, lebar: p.lebar - 16 });
  p.y = Math.max(p.y + 2, p.H - 46);
  p.blokTtd({ cx: p.W - p.m - 30, y: p.y, jabatan: 'Hormat kami,', nama: ttd || tanda.ttd?.nama || profil.namaYayasan || '', kurung: false, ttd: tanda.ttd, stempel: stempelUntuk(tanda, 'ttd'), lebar: 56, tinggi: 15 });
  return hasil(doc, `ucapan-terima-kasih-${String(don.nama || 'donatur').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}.pdf`);
}

// ---------- Laporan kas (menggantikan dialog cetak lewat popup, yang sering diblokir di HP) ----------
export async function pdfKas({ profil, report, meta, tanda = {} }) {
  const JsPDF = await kelasPdf();
  const doc = new JsPDF({ unit: 'mm', format: 'a4' });
  const p = new Kertas(doc, 14);
  await p.kop({ namaYayasan: profil.namaYayasan || 'Yayasan', statusHukum: profil.statusHukum || '' }, null);
  const per = periodLabel(meta.tahun, meta.bulan);
  p.teks(`Laporan Kas ${meta.unit === 'Semua' ? 'Seluruh Bidang' : meta.unit} · ${per}`, { size: 12, style: 'bold', gap: 2 });
  p.tabel(
    [{ judul: 'Saldo awal', w: 1, align: 'right' }, { judul: 'Total masuk', w: 1, align: 'right' }, { judul: 'Total keluar', w: 1, align: 'right' }, { judul: 'Saldo akhir', w: 1, align: 'right' }],
    [[rupiah(report.saldoAwal), rupiah(report.masuk), rupiah(report.keluar), rupiah(report.saldoAkhir)]], { size: 9 },
  );
  const masuk = (t) => t.tipe === 'masuk';
  const kolom = [{ judul: 'Tanggal', w: 17 }, { judul: 'Bidang', w: 17 }, { judul: 'Keterangan', w: 44 }, { judul: 'Masuk', w: 18, align: 'right' }, { judul: 'Keluar', w: 18, align: 'right' }, { judul: 'Saldo', w: 20, align: 'right' }];
  const baris = report.rows.map((t) => [fmtTanggal(t.tanggal), t.kategoriUnit, [t.unitId, t.keterangan].filter(Boolean).join(' - '), masuk(t) ? rupiah(t.jumlah) : '', masuk(t) ? '' : rupiah(t.jumlah), rupiah(t.saldo)]);
  if (!baris.length) baris.push({ span: 'Tidak ada transaksi pada periode ini.' });
  baris.push({ cells: ['', '', 'Total', rupiah(report.masuk), rupiah(report.keluar), rupiah(report.saldoAkhir)], tebal: true, fill: ABU });
  p.tabel(kolom, baris, { size: 8 });
  if (report.perLembaga?.length) {
    p.judul('Per lembaga & sub unit');
    p.tabel([{ judul: 'Lembaga / sub unit', w: 40 }, { judul: 'Masuk', w: 20, align: 'right' }, { judul: 'Keluar', w: 20, align: 'right' }, { judul: 'Selisih', w: 20, align: 'right' }],
      report.perLembaga.map((x) => [x.label, rupiah(x.masuk), rupiah(x.keluar), rupiah(x.masuk - x.keluar)]), { size: 8 });
  }
  if (report.perDana?.some((d) => d.label !== 'Tidak terikat')) {
    p.judul('Rincian per jenis dana');
    p.tabel([{ judul: 'Jenis dana', w: 30 }, { judul: 'Saldo awal', w: 20, align: 'right' }, { judul: 'Masuk', w: 20, align: 'right' }, { judul: 'Keluar', w: 20, align: 'right' }, { judul: 'Saldo akhir', w: 20, align: 'right' }],
      report.perDana.map((d) => [d.label, rupiah(d.saldoAwal), rupiah(d.masuk), rupiah(d.keluar), rupiah(d.saldoAkhir)]), { size: 8 });
  }
  if (tanda.bendahara || tanda.mengetahui) {
    p.ruang(60);
    p.y += 4;
    p.teks(tglPanjang(tglHariIni()), { align: 'right', gap: 2 });
    const y0 = p.y;
    const b1 = p.blokTtd({ cx: p.m + p.lebar * 0.25, y: y0, jabatan: tanda.bendahara?.jabatan || 'Bendahara,', nama: tanda.bendahara?.nama || '', ttd: tanda.bendahara, stempel: stempelUntuk(tanda, 'bendahara') });
    const b2 = p.blokTtd({ cx: p.m + p.lebar * 0.75, y: y0, atas: 'Mengetahui,', jabatan: tanda.mengetahui?.jabatan || 'Ketua', nama: tanda.mengetahui?.nama || '', ttd: tanda.mengetahui, stempel: stempelUntuk(tanda, 'mengetahui') });
    p.y = Math.max(b1, b2);
  }
  p.nomorHalaman(`Dicetak ${new Date().toLocaleDateString('id-ID')}`);
  return hasil(doc, `laporan-kas-${String(meta.unit).toLowerCase()}-${String(meta.tahun).toLowerCase()}${meta.bulan !== 'Semua' ? `-${meta.bulan}` : ''}.pdf`);
}

// ---------- Undangan (surat resmi A4 atau kartu A5 mendatar; satu halaman per penerima bila memakai daftar penerima) ----------
// tanda = { ttd: [img|null, ...], mengetahui: img|null, stempel: img|null } (lihat halaman admin Undangan)
function suratSatu(p, { u, kop, logo, nama, fs, uk, tanda }) {
  const rincian = rincianBaris(u);
  p.kop(kop, logo, { nama: uk.kop, info: uk.kopInfo });
  p.teks([u.tempatSurat, tglPanjang(u.tanggalSurat || tglHariIni())].filter(Boolean).join(', '), { size: fs, align: 'right', gap: 3 });
  const baris = (l, v, x0 = p.m, lbl0 = 24) => {
    const lbl = lbl0 * uk.skalaLabel;
    const y0 = p.y;
    p.teks(l, { size: fs, x: x0, lebar: lbl, gap: 0 });
    const y1 = p.y;
    p.y = y0;
    p.teks(`: ${v}`, { size: fs, x: x0 + lbl, lebar: p.lebar - (x0 - p.m) - lbl, gap: 0.4 });
    p.y = Math.max(p.y, y1);
  };
  if (u.nomor) baris('Nomor', u.nomor);
  baris('Lampiran', u.lampiran || '-');
  baris('Perihal', u.perihal || 'Undangan');
  p.y += 3;
  p.teks('Kepada Yth.', { size: fs, gap: 0 });
  p.teks(nama, { size: fs, style: 'bold', gap: 0 });
  p.teks(u.tempatTujuan || 'di Tempat', { size: fs, gap: 4 });
  if (u.salamPembuka) p.teks(u.salamPembuka, { size: fs, style: 'bold', gap: 2.5 });
  if (u.pembuka) p.teks(u.pembuka, { size: fs, gap: 2.5 });
  rincian.forEach(([l, v]) => baris(l, v, p.m + 8, 34));
  p.y += 2.5;
  if (u.penutup) p.teks(u.penutup, { size: fs, gap: 2.5 });
  if (u.salamPenutup) p.teks(u.salamPenutup, { size: fs, style: 'bold', gap: 4 });

  const penanda = (u.ttd || []).filter((s) => s.jabatan || s.nama || s.asetId).slice(0, 3);
  const bagi = (i, n) => p.m + (p.lebar * (2 * i + 1)) / (2 * n);
  const stempelDi = (slot) => (tanda.stempel && u.stempelDi === slot ? tanda.stempel : null);
  p.ruang(50);
  let bawah = p.y;
  penanda.forEach((s, i) => {
    const img = tanda.ttd?.[i] || null;
    const cx = penanda.length === 1 ? p.m + p.lebar - 32 : bagi(i, penanda.length);
    const b = p.blokTtd({ cx, y: p.y, jabatan: s.jabatan, nama: s.nama || img?.nama || '', ttd: img, stempel: stempelDi(String(i)), lebar: Math.min(62, p.lebar / penanda.length - 4), size: uk.ttd });
    bawah = Math.max(bawah, b);
  });
  p.y = bawah + 2;
  if (u.mengetahuiAktif) {
    p.ruang(48);
    const m = u.mengetahui || {};
    p.y = p.blokTtd({ cx: p.tengah, y: p.y, atas: 'Mengetahui,', jabatan: m.jabatan, nama: m.nama || tanda.mengetahui?.nama || '', ttd: tanda.mengetahui, stempel: stempelDi('m'), tinggi: 22, size: uk.ttd }) + 2;
  }
  const tembusan = String(u.tembusan || '').split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
  if (tembusan.length) {
    p.ruang(8 + tembusan.length * 5);
    p.teks('Tembusan:', { size: uk.tembusan, style: 'bold', gap: 0.3 });
    tembusan.forEach((t, i) => p.teks(`${i + 1}. ${t}`, { size: uk.tembusan, gap: 0.2 }));
  }
}

function kartuSatu(p, doc, { u, kop, logo, nama, fs, uk, tanda }) {
  doc.setDrawColor(...HIJAU);
  doc.setLineWidth(1.2);
  doc.rect(6, 6, p.W - 12, p.H - 12);
  doc.setLineWidth(0.3);
  doc.rect(8.5, 8.5, p.W - 17, p.H - 17);
  p.y = 13;
  if (logo) {
    const sk = Math.min(13 / logo.h, 22 / logo.w);
    doc.addImage(logo.data, 'PNG', (p.W - logo.w * sk) / 2, p.y, logo.w * sk, logo.h * sk);
    p.y += logo.h * sk + 2;
  }
  // Kartu A5 bukan surat dinas: kop & judul mengikuti ukuran lama kecuali admin memilih manual
  const kopKartu = uk.mode === 'manual' ? { nama: uk.kop, info: uk.kopInfo } : { nama: 12, info: 7.5 };
  p.teks(kop.namaYayasan || 'Yayasan', { size: kopKartu.nama, style: 'bold', align: 'center', warna: HIJAU, gap: 0.3 });
  if (kop.statusHukum) p.teks(kop.statusHukum, { size: kopKartu.info, style: 'italic', align: 'center', gap: 1.5 });
  p.teks('UNDANGAN', { size: uk.mode === 'manual' ? uk.judul : 17, style: 'bold', align: 'center', warna: HIJAU, gap: 0.5 });
  const judul = String(u.acara || u.kegiatanNama || u.judul || '').trim();
  if (judul) p.teks(judul, { size: fs + 3, style: 'bold', align: 'center', gap: 2 });
  const sempit = { x: p.m + 8, lebar: p.lebar - 16 };
  p.teks(`Kepada Yth. ${nama}`, { size: fs, align: 'center', gap: 1.5, ...sempit });
  if (u.salamPembuka) p.teks(u.salamPembuka, { size: fs - 1, style: 'italic', align: 'center', gap: 1.5, ...sempit });
  if (u.pembuka) p.teks(u.pembuka, { size: fs - 0.5, align: 'center', gap: 2, ...sempit });
  rincianBaris(u).filter(([l]) => l !== 'Acara').forEach(([l, v]) => {
    const y0 = p.y;
    p.teks(l, { size: fs, style: 'bold', x: p.m + 14, lebar: 34, gap: 0 });
    const y1 = p.y;
    p.y = y0;
    p.teks(`: ${v}`, { size: fs, x: p.m + 48, lebar: p.lebar - 62, gap: 0.5 });
    p.y = Math.max(p.y, y1);
  });
  if (u.penutup) p.teks(u.penutup, { size: fs - 0.5, align: 'center', gap: 2, ...sempit });
  const penanda = (u.ttd || []).filter((s) => s.jabatan || s.nama || s.asetId).slice(0, 3);
  if (!penanda.length) return;
  p.ruang(30);
  let bawah = p.y;
  penanda.forEach((s, i) => {
    const img = tanda.ttd?.[i] || null;
    const cx = p.m + (p.lebar * (2 * i + 1)) / (2 * penanda.length);
    bawah = Math.max(bawah, p.blokTtd({ cx, y: p.y, jabatan: s.jabatan, nama: s.nama || img?.nama || '', ttd: img, stempel: tanda.stempel && u.stempelDi === String(i) ? tanda.stempel : null, lebar: Math.min(56, p.lebar / penanda.length - 4), tinggi: 15, size: uk.mode === 'manual' ? uk.ttd : 10 }));
  });
  p.y = bawah;
}

export async function pdfUndangan({ profil, u, lembaga = [], tanda = {} }) {
  if (kopHilang(u, lembaga)) throw new Error(`Lembaga untuk kop (“${u.atasNama}”) tidak ditemukan lagi (dihapus atau diganti nama). Pilih ulang lembaga atau ganti jenis kop.`);
  const JsPDF = await kelasPdf();
  const kartu = u.format === 'kartu';
  // Ukuran kertas pilihan admin (lib/kertas): surat A4/F4/Letter/Legal tegak, kartu A5/A4 mendatar; dokumen lama tanpa isian = A4 / A5 seperti dulu
  const doc = new JsPDF(kertasDokumen(u, { kartu }).formatPdf);
  const kop = dataKop(profil, u, lembaga);
  const logo = u.tampilLogo === false ? null : await muatLogo(kop.logoUrl);
  const keluarga = await pasangFont(doc, u.fontSurat);
  const arab = await siapkanArab([u, profil, lembaga], u.fontArab);
  // Kartu A5: mode otomatis/lama = tampilan kartu lama (isi dibatasi 10 pt agar muat); manual = ukuran pilihan admin apa adanya.
  // Surat A4: ukuran dari ukuranDokumen() (otomatis = ketentuan persuratan).
  const uk = kartu && ukuranDokumen(u).mode === 'otomatis' ? ukuranDokumen({ ...u, ukuranMode: 'lama' }) : ukuranDokumen(u);
  const fs = uk.isi;
  const batasKartu = uk.mode === 'manual' ? fs : Math.min(fs, ukuranFont(10, u.fontSurat));
  const daftar = penerimaFinal(u);
  daftar.forEach((nama, i) => {
    if (i > 0) doc.addPage();
    const p = new Kertas(doc, kartu ? 13 : 18, kartu ? null : marginDokumen(u));
    p.fam = keluarga;
    p.arab = arab;
    (kartu ? kartuSatu : (pp, _d, o) => suratSatu(pp, o))(p, doc, { u, kop, logo, nama, fs: kartu ? batasKartu : fs, uk, tanda });
  });
  const dasar = String(u.acara || u.kegiatanNama || u.judul || 'undangan').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'undangan';
  return hasil(doc, `undangan-${dasar}${daftar.length > 1 ? `-${daftar.length}-penerima` : ''}.pdf`);
}

// ---------- Notulen rapat ----------
export async function pdfNotulen({ profil, n, tanda = {} }) {
  const JsPDF = await kelasPdf();
  const doc = new JsPDF({ unit: 'mm', format: 'a4' });
  const p = new Kertas(doc);
  await p.kop(profil, await muatLogo(profil.logoUrl));
  p.teks('NOTULEN RAPAT', { size: 13, style: 'bold', align: 'center', gap: 0.5 });
  p.teks(String(n.judul || '').toUpperCase(), { size: 12, style: 'bold', align: 'center', gap: 0.5 });
  p.teks(n.nomor ? `Nomor: ${n.nomor}` : '', { size: 9.5, align: 'center', gap: n.nomor ? 3 : 1 });

  const info = [['Jenis rapat', n.jenis], ['Hari, tanggal', hariTanggal(n.tanggal)], ['Waktu', waktuRapat(n)], ['Tempat', n.tempat], ['Pimpinan rapat', n.pimpinan], ['Notulis', n.notulis]].filter(([, v]) => v);
  info.forEach(([a, b]) => p.teks(`${a}: ${b}`, { size: 10, gap: 0.8 }));

  const peserta = (n.peserta || []).filter((x) => String(x.nama || '').trim());
  if (peserta.length) {
    p.judul(`Daftar Hadir (${hadirDari(n).length} dari ${peserta.length})`);
    p.tabel([{ judul: 'No', w: 10, align: 'center' }, { judul: 'Nama', w: 80 }, { judul: 'Jabatan', w: 60 }, { judul: 'Kehadiran', w: 30 }],
      peserta.map((x, i) => [String(i + 1), x.nama, x.jabatan || '-', x.hadir === false ? 'Tidak hadir' : 'Hadir']), { size: 9 });
  }

  const agenda = (n.agenda || []).filter((a) => String(a.teks || '').trim());
  if (agenda.length) {
    p.judul('Agenda');
    agenda.forEach((a, i) => p.teks(`${i + 1}. ${String(a.teks).trim()}`, { size: 10, gap: 0.8 }));
  }

  if (String(n.pembahasan || '').trim()) {
    p.judul('Pembahasan');
    String(n.pembahasan).trim().split(/\n{2,}/).forEach((para) => p.teks(para.trim(), { size: 10, gap: 2 }));
  }

  const kep = (n.keputusan || []).filter((k) => String(k.uraian || '').trim() || k.jenis === 'panitia');
  if (kep.length) {
    p.judul('Keputusan Rapat');
    kep.forEach((k, i) => {
      p.teks(`${i + 1}. ${String(k.uraian || '').trim() || judulKeputusanPanitia(k)}`, { size: 10, style: 'bold', gap: 0.8 });
      if (k.jenis !== 'panitia') return;
      if (String(k.uraian || '').trim()) p.teks(judulKeputusanPanitia(k), { size: 9.5, x: p.m + 5, lebar: p.lebar - 5, gap: 0.8 });
      kelompokSeksi(k.struktur, true).forEach((g) => p.teks(`${g.seksi}: ${g.anggota.map((r) => `${r.jabatan} ${r.nama}`).join('; ')}`, { size: 9, x: p.m + 5, lebar: p.lebar - 5, gap: 0.6 }));
      const rab = (k.rab || []).filter((r) => String(r.kategori || '').trim() && Number(r.jumlah) > 0);
      if (rab.length) p.teks(`RAB: ${rab.map((r) => `${r.kategori} ${rupiah(r.jumlah)}`).join('; ')} (total ${rupiah(rab.reduce((a, r) => a + Number(r.jumlah), 0))})`, { size: 9, x: p.m + 5, lebar: p.lebar - 5, gap: 1.5 });
    });
  }

  const tindak = (n.tindakLanjut || []).filter((t) => String(t.tugas || '').trim());
  if (tindak.length) {
    p.judul('Tindak Lanjut');
    p.tabel([{ judul: 'No', w: 9, align: 'center' }, { judul: 'Tugas', w: 82 }, { judul: 'Penanggung jawab', w: 40 }, { judul: 'Tenggat', w: 30 }, { judul: 'Status', w: 19 }],
      tindak.map((t, i) => [String(i + 1), t.tugas, t.pj || '-', t.tenggat ? tglPanjang(t.tenggat) : '-', t.selesai ? 'Selesai' : 'Belum']), { size: 9 });
  }

  const b = n.berikutnya || {};
  if (b.tanggal) p.teks(`Rapat berikutnya: ${[hariTanggal(b.tanggal), String(b.jam || '').trim() && `${String(b.jam).trim().replace(':', '.')} WIB`, String(b.tempat || '').trim()].filter(Boolean).join(', ')}`, { size: 10, gap: 3 });
  p.teks('Demikian notulen rapat ini dibuat dengan sebenarnya untuk dipergunakan sebagaimana mestinya.', { size: 10, gap: 3 });

  p.ruang(60);
  p.y += 3;
  p.teks([n.tempat && String(n.tempat).split(',')[0].trim(), tglPanjang(n.tanggal)].filter(Boolean).join(', '), { align: 'right', gap: 3 });
  const y0 = p.y;
  const b1 = p.blokTtd({ cx: p.m + p.lebar * 0.25, y: y0, jabatan: 'Notulis,', nama: n.notulis || tanda.notulis?.nama || '', ttd: tanda.notulis, stempel: stempelUntuk(tanda, 'notulis') });
  const b2 = p.blokTtd({ cx: p.m + p.lebar * 0.75, y: y0, jabatan: 'Pimpinan Rapat,', nama: n.pimpinan || tanda.pimpinan?.nama || '', ttd: tanda.pimpinan, stempel: stempelUntuk(tanda, 'pimpinan') });
  p.y = Math.max(b1, b2);
  p.nomorHalaman(profil.namaYayasan || '');
  return hasil(doc, `notulen-${(n.judul || 'rapat').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'rapat'}.pdf`);
}

// ---------- Surat (resmi & tidak resmi; isi berupa blok paragraf / daftar / rincian) ----------
// tanda = { ttd: [img|null, ...], mengetahui: img|null, stempel: img|null } — sama seperti pdfUndangan.
export async function pdfSurat({ profil, s, lembaga = [], tanda = {} }) {
  if (kopSuratHilang(s, lembaga)) throw new Error(`${s.kopJenis === 'unit' ? 'Unit' : 'Lembaga'} untuk kop (“${s.atasNama}”) tidak ditemukan lagi (dihapus atau diganti nama). Pilih ulang atau ganti jenis kop.`);
  const JsPDF = await kelasPdf();
  const doc = new JsPDF(kertasDokumen(s).formatPdf);
  const p = new Kertas(doc, 20, marginDokumen(s));
  p.fam = await pasangFont(doc, s.fontSurat);
  p.arab = await siapkanArab([s, profil, lembaga], s.fontArab);
  const uk = ukuranDokumen(s);
  const fs = uk.isi;
  const kop = dataKopSurat(profil, s, lembaga);
  if (kop) await p.kop(kop, s.tampilLogo === false ? null : await muatLogo(kop.logoUrl), { nama: uk.kop, info: uk.kopInfo });

  // Dua kolom "label : isi" dengan isi yang boleh turun baris
  const baris = (l, v, x0 = p.m, lbl0 = 24) => {
    const lbl = lbl0 * uk.skalaLabel;
    p.ruang(8);
    const y0 = p.y;
    p.teks(l, { size: fs, x: x0, lebar: lbl, gap: 0 });
    const y1 = p.y;
    p.y = y0;
    p.teks(`: ${v}`, { size: fs, x: x0 + lbl, lebar: p.lebar - (x0 - p.m) - lbl, gap: 0.4 });
    p.y = Math.max(p.y, y1);
  };
  const paragraf = (teks, gap = 2.5) => String(teks || '').trim().split(/\n{2,}/).filter(Boolean).forEach((para) => p.teks(para.trim(), { size: fs, gap }));

  p.teks([s.tempatSurat, tglPanjang(s.tanggalSurat || tglHariIni())].filter(Boolean).join(', '), { size: fs, align: 'right', gap: 3 });

  if (s.bentuk === 'judul') {
    p.teks(String(s.judulSurat || '').toUpperCase(), { size: uk.judul, style: 'bold', align: 'center', gap: 0.5 });
    if (s.nomor) p.teks(`Nomor: ${s.nomor}`, { size: fs, align: 'center', gap: 4 }); else p.y += 3;
  } else {
    if (s.nomor) baris('Nomor', s.nomor);
    if (s.ragam === 'resmi' || s.lampiran) baris('Lampiran', s.lampiran || '-');
    if (s.perihal) baris('Perihal', s.perihal);
    p.y += 3;
  }
  const kepada = String(s.kepada || '').split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
  if (s.bentuk !== 'judul' && kepada.length) {
    p.teks('Kepada Yth.', { size: fs, gap: 0 });
    kepada.forEach((k) => p.teks(k, { size: fs, style: 'bold', gap: 0 }));
    p.teks(s.tempatTujuan || '', { size: fs, gap: 4 });
  }

  if (s.salamPembuka) p.teks(s.salamPembuka, { size: fs, style: 'bold', gap: 2.5 });
  if (s.pembuka) paragraf(s.pembuka);
  blokTerisi(s.isi).forEach((b) => {
    if (b.tipe === 'daftar') {
      butirDaftar(b.teks).forEach((t, i) => {
        p.ruang(8);
        const y0 = p.y;
        p.teks(penanda(b.gaya, i), { size: fs, x: p.m + 4, lebar: 8, gap: 0 });
        const y1 = p.y;
        p.y = y0;
        p.teks(t, { size: fs, x: p.m + 12, lebar: p.lebar - 12, gap: 0.8 });
        p.y = Math.max(p.y, y1);
      });
      p.y += 1.7;
    } else if (b.tipe === 'rincian') {
      barisRincian(b).forEach(([l, v]) => baris(l, v || '....................', p.m + 8, 38));
      p.y += 2;
    } else paragraf(b.teks);
  });
  if (s.penutup) paragraf(s.penutup);
  if (s.salamPenutup) p.teks(s.salamPenutup, { size: fs, style: 'bold', gap: 4 });

  const penandaList = (s.ttd || []).filter((x) => x.jabatan || x.nama || x.asetId).slice(0, MAKS_PENANDA);
  const bagi = (i, n) => p.m + (p.lebar * (2 * i + 1)) / (2 * n);
  const stempelDi = (slot) => (tanda.stempel && s.stempelDi === slot ? tanda.stempel : null);
  if (penandaList.length) {
    p.ruang(50);
    let bawah = p.y;
    penandaList.forEach((x, i) => {
      const img = tanda.ttd?.[i] || null;
      const cx = penandaList.length === 1 ? p.m + p.lebar - 32 : bagi(i, penandaList.length);
      bawah = Math.max(bawah, p.blokTtd({ cx, y: p.y, jabatan: x.jabatan, nama: x.nama || img?.nama || '', ttd: img, stempel: stempelDi(String(i)), lebar: Math.min(62, p.lebar / penandaList.length - 4), size: uk.ttd }));
    });
    p.y = bawah + 2;
  }
  if (s.mengetahuiAktif) {
    p.ruang(48);
    const m = s.mengetahui || {};
    p.y = p.blokTtd({ cx: p.tengah, y: p.y, atas: 'Mengetahui,', jabatan: m.jabatan, nama: m.nama || tanda.mengetahui?.nama || '', ttd: tanda.mengetahui, stempel: stempelDi('m'), tinggi: 22, size: uk.ttd }) + 2;
  }
  const tembusan = String(s.tembusan || '').split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
  if (tembusan.length) {
    p.ruang(8 + tembusan.length * 5);
    p.teks('Tembusan:', { size: uk.tembusan, style: 'bold', gap: 0.3 });
    tembusan.forEach((t, i) => p.teks(`${i + 1}. ${t}`, { size: uk.tembusan, gap: 0.2 }));
  }
  if (doc.getNumberOfPages() > 1) p.nomorHalaman(s.nomor || '');
  const dasar = namaSurat(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'surat';
  return hasil(doc, `surat-${dasar}.pdf`);
}
