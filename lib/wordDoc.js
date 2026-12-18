// Pembuat Word (.docx) untuk Surat & Undangan — padanan lib/pdfdoc.js. Dijalankan di browser; pustaka `docx` dimuat saat dibutuhkan saja.
// Isi, urutan, ukuran huruf (lib/ukuranSurat), margin, jenis huruf, dan ukuran kertas (lib/kertas) mengikuti pilihan yang sama dengan PDF,
// tetapi hasilnya dokumen Word biasa yang bisa disunting: tulisan Arab berupa TEKS (bukan gambar) dan menyambung oleh Word sendiri.
//
// Perbedaan yang disengaja dari PDF:
//   • Font ditulis sebagai NAMA font Word (Times New Roman, Calibri, ...); font itu harus ada di komputer pembuka. PDF menanam font pengganti bebas lisensi.
//   • Font Arab: Word memakai font yang dipilih bila terpasang di komputer, bila tidak diganti font Arab bawaan Windows/Office.
//   • Nomor halaman "Halaman N" hanya pada halaman 2 dst. (Word tidak tahu jumlah halaman saat file dibuat).
//   • Stempel melayang di atas tanda tangan (posisi bisa digeser di Word).
import { tglHariIni, tglPanjang } from './kegiatan';
import { dataKop, kopHilang, penerimaFinal, rincianBaris } from './undangan';
import { MAKS_PENANDA, barisRincian, blokTerisi, butirDaftar, dataKopSurat, kopSuratHilang, namaSurat, penanda } from './surat';
import { ukuranFont } from './fontSurat';
import { marginDokumen, ukuranDokumen } from './ukuranSurat';
import { cariFontArab } from './fontArab';
import { kertasDokumen } from './kertas';
import { muatKotak } from './ttd';

const HIJAU_HEX = '047857';
const FONT_WORD = { bawaan: 'Arial', times: 'Times New Roman', calibri: 'Calibri', cambria: 'Cambria', verdana: 'Verdana', courier: 'Courier New' };
const FONT_ARAB_WORD = { amiri: 'Amiri', scheherazade: 'Scheherazade New', naskh: 'Noto Naskh Arabic', lateef: 'Lateef', kufi: 'Noto Kufi Arabic' };
export const MIME_DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

const RE_ARAB = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
const tw = (mm) => Math.round(mm * 56.6929); // mm → twip (1/1440 inci)
const hp = (pt) => Math.max(2, Math.round(pt * 2)); // pt → setengah poin
const emu = (mm) => Math.round(mm * 36000);
const px = (mm) => Math.max(1, Math.round(mm * 3.7795)); // mm → piksel 96 dpi

async function muatLogo(url) {
  const { muatLogo: muat } = await import('./pdfdoc');
  return muat(url);
}

// 'data:image/png;base64,...' → { type, data: Uint8Array }; format selain png/jpg/gif → null (dilewati, seperti PDF tanpa gambar)
function gambarDariDataUrl(img) {
  const m = /^data:image\/(png|jpe?g|gif);base64,(.*)$/s.exec(String(img?.data || ''));
  if (!m) return null;
  const bin = atob(m[2]);
  const data = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) data[i] = bin.charCodeAt(i);
  return { type: m[1] === 'jpeg' ? 'jpg' : m[1], data };
}

// Potong teks menjadi potongan Arab / bukan Arab. Spasi ikut potongan sebelumnya supaya tidak memecah baris Arab.
export function pecahArab(str) {
  const out = [];
  String(str ?? '').split(/(\s+)/).filter((t) => t !== '').forEach((t) => {
    const spasi = /^\s+$/.test(t);
    const arab = spasi ? (out.length ? out[out.length - 1].arab : false) : RE_ARAB.test(t);
    if (out.length && out[out.length - 1].arab === arab) out[out.length - 1].teks += t;
    else out.push({ teks: t, arab });
  });
  return out.length ? out : [{ teks: '', arab: false }];
}
const arabMurni = (s) => RE_ARAB.test(String(s ?? '')) && !/[A-Za-z]/.test(String(s ?? ''));

// ---------- Alat penyusun ----------
function siapkan(D, d, uk) {
  const fa = cariFontArab(d.fontArab);
  const ctx = { D, latin: FONT_WORD[d.fontSurat] || FONT_WORD.bawaan, arab: FONT_ARAB_WORD[fa.id] || 'Traditional Arabic', skalaArab: fa.skala, uk };
  const A = D.AlignmentType;
  const tanpa = { style: D.BorderStyle.NONE, size: 0, color: 'FFFFFF' };
  ctx.pos = { kiri: A.LEFT, tengah: A.CENTER, kanan: A.RIGHT };
  ctx.tanpaBorder = { top: tanpa, bottom: tanpa, left: tanpa, right: tanpa };
  ctx.tabelTanpaBorder = { ...ctx.tanpaBorder, insideHorizontal: tanpa, insideVertical: tanpa };
  return ctx;
}

// Potongan teks → TextRun (baris baru = <w:br/>; potongan Arab = run kanan-ke-kiri dengan font & ukuran huruf kompleks)
function runs(c, str, { size, bold = false, italics = false, color } = {}) {
  const { D } = c;
  const out = [];
  String(str ?? '').split(/\r?\n/).forEach((baris, i) => {
    pecahArab(baris).forEach((g, j) => {
      const dasar = { text: g.teks, bold, italics, color, break: i > 0 && j === 0 ? 1 : undefined };
      if (g.arab) {
        const u = hp(size * c.skalaArab);
        out.push(new D.TextRun({ ...dasar, font: { ascii: c.arab, hAnsi: c.arab, cs: c.arab }, size: u, sizeComplexScript: u, rightToLeft: true, boldComplexScript: bold, italicsComplexScript: italics }));
      } else {
        out.push(new D.TextRun({ ...dasar, font: { ascii: c.latin, hAnsi: c.latin, cs: c.latin }, size: hp(size), sizeComplexScript: hp(size) }));
      }
    });
  });
  return out;
}

// Satu paragraf. after = jarak bawah (mm); kiri/gantung = indentasi (mm)
function para(c, str, { size, bold, italics, color, align = 'kiri', after = 2.5, kiri, gantung, tab, keepNext = false, sebelum = 0, baris = 288, border } = {}) {
  const { D } = c;
  const rtl = arabMurni(str);
  return new D.Paragraph({
    border,
    alignment: align === 'kiri' && rtl ? undefined : c.pos[align],
    bidirectional: rtl || undefined,
    keepNext,
    spacing: { before: tw(sebelum), after: tw(after), line: baris },
    indent: kiri !== undefined ? { left: tw(kiri), hanging: gantung ? tw(gantung) : undefined } : undefined,
    tabStops: tab !== undefined ? [{ type: D.TabStopType.LEFT, position: tw(tab) }] : undefined,
    children: runs(c, str, { size, bold, italics, color }),
  });
}

// "Label : isi" — isi boleh turun baris dan tetap sejajar (indentasi gantung + tab), seperti kolom di PDF
function barisLabel(c, l, v, { size, indent = 0, label = 24, after = 0.4, bold = false, baris = 288 }) {
  const { D } = c;
  const lbl = label * c.uk.skalaLabel;
  return new D.Paragraph({
    spacing: { after: tw(after), line: baris },
    indent: { left: tw(indent + lbl), hanging: tw(lbl) },
    tabStops: [{ type: D.TabStopType.LEFT, position: tw(indent + lbl) }],
    children: [...runs(c, l, { size, bold }), new D.TextRun({ text: '\t' }), ...runs(c, `: ${v}`, { size })],
  });
}

const paragrafBerjarak = (c, teks, o) => String(teks || '').trim().split(/\n{2,}/).filter(Boolean).map((p) => para(c, p.trim(), o));

function tabel(c, lebarMm, kolomMm, sel) {
  const { D } = c;
  const kolom = kolomMm.map(tw);
  return new D.Table({
    width: { size: tw(lebarMm), type: D.WidthType.DXA },
    columnWidths: kolom,
    borders: c.tabelTanpaBorder,
    margins: { top: 0, bottom: 0, left: 0, right: 0 },
    rows: [new D.TableRow({
      cantSplit: true,
      children: sel.map((anak, i) => new D.TableCell({ width: { size: kolom[i], type: D.WidthType.DXA }, borders: c.tanpaBorder, children: anak.length ? anak : [new D.Paragraph({})] })),
    })],
  });
}

// Gambar tanda tangan / stempel → ImageRun; lebar/tinggi maksimum dalam mm
function gambarRun(c, img, maxW, maxH, extra = {}) {
  const g = gambarDariDataUrl(img);
  if (!g || !(img.w > 0) || !(img.h > 0)) return null;
  const { w, h } = muatKotak(img.w, img.h, maxW, maxH);
  return { run: new c.D.ImageRun({ type: g.type, data: g.data, transformation: { width: px(w), height: px(h) }, ...extra }), w, h };
}

// Blok penandatangan: [tanggal] [atas] jabatan, ruang tanda tangan (+ stempel melayang), ( nama ). Mengembalikan daftar paragraf untuk satu sel/kolom.
function blokTtd(c, { jabatan = '', nama = '', atas = '', tanggal = '', ttd = null, stempel = null, lebar = 62, tinggi = 22, size, kurung = true }) {
  const { D } = c;
  const out = [];
  const baris = (t, o = {}) => out.push(para(c, t, { size, align: 'tengah', after: 0.4, keepNext: true, ...o }));
  if (tanggal) baris(tanggal);
  if (atas) baris(atas);
  if (jabatan) baris(jabatan);
  const gTtd = ttd ? gambarRun(c, ttd, 38, tinggi - 1) : null;
  const sz = Math.min(26, tinggi + 3);
  const gStempel = stempel ? gambarRun(c, stempel, sz, sz, {
    floating: {
      horizontalPosition: { relative: D.HorizontalPositionRelativeFrom.COLUMN, offset: emu(Math.max(0, lebar / 2 - sz / 2 - lebar * 0.2)) },
      verticalPosition: { relative: D.VerticalPositionRelativeFrom.PARAGRAPH, offset: emu(-1.5) },
      allowOverlap: true,
      behindDocument: false,
      wrap: { type: D.TextWrappingType.NONE },
    },
  }) : null;
  const children = [gStempel?.run, gTtd?.run].filter(Boolean);
  // Ruang tanda tangan selalu setinggi `tinggi` mm: paragraf kosong setinggi satu baris teks, jadi jarak bawahnya dikurangi agar nama sejajar
  const tinggiBaris = children.length ? 0 : size * 0.3528 * 1.2;
  out.push(new D.Paragraph({
    alignment: D.AlignmentType.CENTER,
    keepNext: true,
    spacing: { before: tw(0.5), after: tw(Math.max(0, tinggi - (gTtd ? gTtd.h : 0) - tinggiBaris)), line: 240, lineRule: D.LineRuleType.AUTO },
    children,
  }));
  const tampil = nama ? (kurung ? `( ${nama} )` : nama) : '( .......................... )';
  out.push(para(c, tampil, { size, bold: true, align: 'tengah', after: 3 }));
  return out;
}

// Kop: logo (kiri) + nama/status/kontak, lalu garis ganda. Tanpa logo = teks di tengah.
function kopWord(c, kop, logo, { nama, info }, lebarMm) {
  const { D } = c;
  const out = [];
  const panitia = (kop.kopBaris || []).length > 0 || !!kop.sekretariat; // kop panitia (format surat): teks di tengah, kotak sekretariat
  const kontak = [kop.alamat, [kop.telepon, kop.email].filter(Boolean).join(' · ')].filter(Boolean).join('\n');
  const teks = (align) => {
    const t = [para(c, kop.namaYayasan || 'Yayasan', { size: nama, bold: true, color: panitia ? '000000' : HIJAU_HEX, align, after: 0.3 })];
    (kop.kopBaris || []).forEach((b) => t.push(para(c, b, { size: Math.max(info, nama - 2), align, after: 0.3 })));
    if (kop.statusHukum) t.push(para(c, kop.statusHukum, { size: info, italics: true, align, after: 0.3 }));
    if (kontak) t.push(para(c, kontak, { size: info, align, after: 0.3 }));
    return t;
  };
  const g = logo ? gambarRun(c, { ...logo, data: logo.data }, 24, 18) : null;
  if (g) {
    // Panitia: logo kiri, teks di tengah (kolom kanan dengan lebar simetris agar teks jatuh di tengah halaman)
    out.push(panitia
      ? tabel(c, lebarMm, [26, lebarMm - 52, 26], [[new D.Paragraph({ children: [g.run] })], teks('tengah'), []])
      : tabel(c, lebarMm, [26, lebarMm - 26], [[new D.Paragraph({ children: [g.run] })], teks('kiri')]));
  } else out.push(...teks('tengah'));
  if (kop.sekretariat) {
    const sisi = { style: D.BorderStyle.SINGLE, size: 6, space: 2, color: '000000' };
    out.push(para(c, kop.sekretariat, { size: info, align: 'tengah', after: 3, border: { top: sisi, bottom: sisi, left: sisi, right: sisi } }));
  } else {
    out.push(new D.Paragraph({ border: { bottom: { style: D.BorderStyle.DOUBLE, size: 6, space: 1, color: '000000' } }, spacing: { after: tw(3) }, children: [] }));
  }
  return out;
}

const dasarNama = (s, cadangan) => String(s || cadangan).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || cadangan;

function halaman(D, kertas, margin, tambahan = {}) {
  return {
    size: { width: tw(kertas.w), height: tw(kertas.h), orientation: kertas.orientasi === 'landscape' ? D.PageOrientation.LANDSCAPE : D.PageOrientation.PORTRAIT },
    margin: { top: tw(margin.atas), right: tw(margin.kanan), bottom: tw(margin.bawah), left: tw(margin.kiri), header: tw(8), footer: tw(8) },
    ...tambahan,
  };
}

// Penandatangan sejajar: 1 orang di kanan (seperti PDF), 2-3 orang dibagi rata
function barisPenanda(c, penandaList, tanda, stempelDi, { lebarMm, size, tinggi, lebarTtd }) {
  const n = penandaList.length;
  const kolom = n === 1 ? [Math.max(10, lebarMm - 64), 64] : penandaList.map(() => lebarMm / n);
  const blok = penandaList.map((x, i) => {
    const img = tanda.ttd?.[i] || null;
    const lbKolom = kolom[n === 1 ? 1 : i];
    return blokTtd(c, { jabatan: x.jabatan, nama: x.nama || img?.nama || '', ttd: img, stempel: stempelDi(String(i)), lebar: Math.min(lebarTtd, lbKolom - 4), tinggi, size });
  });
  return tabel(c, lebarMm, kolom, n === 1 ? [[], blok[0]] : blok);
}

function pasangTembusan(c, teksTembusan, size, out) {
  const tembusan = String(teksTembusan || '').split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
  if (!tembusan.length) return;
  out.push(para(c, 'Tembusan:', { size, bold: true, after: 0.3, keepNext: true }));
  tembusan.forEach((t, i) => out.push(para(c, `${i + 1}. ${t}`, { size, after: 0.2 })));
}

function pasangMengetahui(c, d, tanda, stempelDi, { lebarMm, size, out }) {
  if (!d.mengetahuiAktif) return;
  const m = d.mengetahui || {};
  out.push(...blokTtd(c, { atas: 'Mengetahui,', jabatan: m.jabatan, nama: m.nama || tanda.mengetahui?.nama || '', ttd: tanda.mengetahui, stempel: stempelDi('m'), tinggi: 22, size, lebar: lebarMm }));
}

async function bungkus(D, dokumen) {
  return D.Packer.toBlob(dokumen);
}

// ---------- Surat ----------
// Parameter `logo` (opsional): {data,w,h} | null — diisi bila logo sudah dimuat; undefined = dimuat dari kop.
export async function wordSurat({ profil, s, lembaga = [], tanda = {}, logo }) {
  if (kopSuratHilang(s, lembaga)) throw new Error(`${s.kopJenis === 'unit' ? 'Unit' : 'Lembaga'} untuk kop (“${s.atasNama}”) tidak ditemukan lagi (dihapus atau diganti nama). Pilih ulang atau ganti jenis kop.`);
  const D = await import('docx');
  const kertas = kertasDokumen(s);
  const tepi = marginDokumen(s);
  const margin = tepi ? { ...tepi } : { kiri: 20, kanan: 20, atas: 20, bawah: 26 }; // margin lama menyisakan 6 mm ekstra di bawah, sama seperti PDF
  const uk = ukuranDokumen(s);
  const fs = uk.isi;
  const c = siapkan(D, s, uk);
  const lebarMm = kertas.lebar - margin.kiri - margin.kanan;
  const kop = dataKopSurat(profil, s, lembaga);
  const logoMuat = kop && s.tampilLogo !== false ? (logo !== undefined ? logo : await muatLogo(kop.logoUrl)) : null;
  const out = [];
  const P = (t, o = {}) => para(c, t, { size: fs, ...o });
  const stempelDi = (slot) => (tanda.stempel && s.stempelDi === slot ? tanda.stempel : null);

  if (kop) out.push(...kopWord(c, kop, logoMuat, { nama: uk.kop, info: uk.kopInfo }, lebarMm));
  out.push(P([s.tempatSurat, tglPanjang(s.tanggalSurat || tglHariIni())].filter(Boolean).join(', '), { align: 'kanan', after: 3 }));

  if (s.bentuk === 'judul') {
    out.push(para(c, String(s.judulSurat || '').toUpperCase(), { size: uk.judul, bold: true, align: 'tengah', after: 0.5 }));
    out.push(s.nomor ? P(`Nomor: ${s.nomor}`, { align: 'tengah', after: 4 }) : P('', { after: 3 }));
  } else {
    if (s.nomor) out.push(barisLabel(c, 'Nomor', s.nomor, { size: fs }));
    if (s.ragam === 'resmi' || s.lampiran) out.push(barisLabel(c, 'Lampiran', s.lampiran || '-', { size: fs }));
    if (s.perihal) out.push(barisLabel(c, 'Perihal', s.perihal, { size: fs }));
    out.push(P('', { after: 2 }));
  }
  const kepada = String(s.kepada || '').split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
  if (s.bentuk !== 'judul' && kepada.length) {
    out.push(P('Kepada Yth.', { after: 0 }));
    kepada.forEach((k) => out.push(P(k, { bold: true, after: 0 })));
    out.push(P(s.tempatTujuan || '', { after: 4 }));
  }

  if (s.salamPembuka) out.push(P(s.salamPembuka, { bold: true }));
  if (s.pembuka) out.push(...paragrafBerjarak(c, s.pembuka, { size: fs }));
  blokTerisi(s.isi).forEach((b) => {
    if (b.tipe === 'daftar') {
      butirDaftar(b.teks).forEach((t, i) => {
        out.push(new D.Paragraph({
          spacing: { after: tw(0.8), line: 288 },
          indent: { left: tw(12), hanging: tw(8) },
          tabStops: [{ type: D.TabStopType.LEFT, position: tw(12) }],
          children: [...runs(c, penanda(b.gaya, i), { size: fs }), new D.TextRun({ text: '\t' }), ...runs(c, t, { size: fs })],
        }));
      });
      out.push(P('', { after: 0.5 }));
    } else if (b.tipe === 'rincian') {
      barisRincian(b).forEach(([l, v]) => out.push(barisLabel(c, l, v || '....................', { size: fs, indent: 8, label: 38 })));
      out.push(P('', { after: 1 }));
    } else out.push(...paragrafBerjarak(c, b.teks, { size: fs }));
  });
  if (s.penutup) out.push(...paragrafBerjarak(c, s.penutup, { size: fs }));
  if (s.salamPenutup) out.push(P(s.salamPenutup, { bold: true, after: 4, keepNext: true }));

  const penandaList = (s.ttd || []).filter((x) => x.jabatan || x.nama || x.asetId).slice(0, MAKS_PENANDA);
  if (penandaList.length) out.push(barisPenanda(c, penandaList, tanda, stempelDi, { lebarMm, size: uk.ttd, tinggi: 22, lebarTtd: 62 }));
  pasangMengetahui(c, s, tanda, stempelDi, { lebarMm, size: uk.ttd, out });
  pasangTembusan(c, s.tembusan, uk.tembusan, out);

  const gayaFooter = { size: 16, color: '6E6E6E', font: c.latin };
  const nomorHalaman = (D2) => new D2.Footer({
    children: [new D2.Paragraph({ alignment: D2.AlignmentType.RIGHT, children: [new D2.TextRun({ text: 'Halaman ', ...gayaFooter }), new D2.TextRun({ children: [D2.PageNumber.CURRENT], ...gayaFooter }), ...(s.nomor ? [new D2.TextRun({ text: `  ·  ${s.nomor}`, ...gayaFooter })] : [])] })],
  });
  const dokumen = new D.Document({
    creator: profil.namaYayasan || 'SIM Yayasan Terpadu',
    title: namaSurat(s),
    styles: { default: { document: { run: { font: c.latin, size: hp(fs) } } } },
    sections: [{
      properties: { page: halaman(D, kertas, margin), titlePage: true },
      footers: { default: nomorHalaman(D), first: new D.Footer({ children: [new D.Paragraph({})] }) },
      children: out,
    }],
  });
  return { blob: await bungkus(D, dokumen), nama: `surat-${dasarNama(namaSurat(s), 'surat')}.docx` };
}

// ---------- Undangan (surat resmi atau kartu; satu bagian/halaman per penerima) ----------
function undanganSurat(c, { u, kop, logo, nama, fs, uk, tanda, lebarMm }) {
  const { D } = c;
  const out = [];
  const P = (t, o = {}) => para(c, t, { size: fs, ...o });
  const stempelDi = (slot) => (tanda.stempel && u.stempelDi === slot ? tanda.stempel : null);
  out.push(...kopWord(c, kop, logo, { nama: uk.kop, info: uk.kopInfo }, lebarMm));
  out.push(P([u.tempatSurat, tglPanjang(u.tanggalSurat || tglHariIni())].filter(Boolean).join(', '), { align: 'kanan', after: 3 }));
  if (u.nomor) out.push(barisLabel(c, 'Nomor', u.nomor, { size: fs }));
  out.push(barisLabel(c, 'Lampiran', u.lampiran || '-', { size: fs }));
  out.push(barisLabel(c, 'Perihal', u.perihal || 'Undangan', { size: fs }));
  out.push(P('', { after: 2 }));
  out.push(P('Kepada Yth.', { after: 0 }));
  out.push(P(nama, { bold: true, after: 0 }));
  out.push(P(u.tempatTujuan || 'di Tempat', { after: 4 }));
  if (u.salamPembuka) out.push(P(u.salamPembuka, { bold: true }));
  if (u.pembuka) out.push(P(u.pembuka));
  rincianBaris(u).forEach(([l, v]) => out.push(barisLabel(c, l, v, { size: fs, indent: 8, label: 34 })));
  out.push(P('', { after: 1 }));
  if (u.penutup) out.push(P(u.penutup));
  if (u.salamPenutup) out.push(P(u.salamPenutup, { bold: true, after: 4, keepNext: true }));
  const penandaList = (u.ttd || []).filter((x) => x.jabatan || x.nama || x.asetId).slice(0, MAKS_PENANDA);
  if (penandaList.length) out.push(barisPenanda(c, penandaList, tanda, stempelDi, { lebarMm, size: uk.ttd, tinggi: 22, lebarTtd: 62 }));
  pasangMengetahui(c, u, tanda, stempelDi, { lebarMm, size: uk.ttd, out });
  pasangTembusan(c, u.tembusan, uk.tembusan, out);
  return out;
}

function undanganKartu(c, { u, kop, logo, nama, fs, uk, tanda, lebarMm }) {
  const out = [];
  const T = (t, o = {}) => para(c, t, { align: 'tengah', baris: 252, ...o });
  // Kartu bukan surat dinas: kop & judul mengikuti ukuran kartu kecuali admin memilih manual (sama dengan PDF)
  const kopKartu = uk.mode === 'manual' ? { nama: uk.kop, info: uk.kopInfo } : { nama: 12, info: 7.5 };
  const g = logo ? gambarRun(c, logo, 22, 13) : null;
  if (g) out.push(new c.D.Paragraph({ alignment: c.D.AlignmentType.CENTER, spacing: { after: tw(2) }, children: [g.run] }));
  out.push(T(kop.namaYayasan || 'Yayasan', { size: kopKartu.nama, bold: true, color: HIJAU_HEX, after: 0.3 }));
  if (kop.statusHukum) out.push(T(kop.statusHukum, { size: kopKartu.info, italics: true, after: 1.5 }));
  out.push(T('UNDANGAN', { size: uk.mode === 'manual' ? uk.judul : 17, bold: true, color: HIJAU_HEX, after: 0.5 }));
  const judul = String(u.acara || u.kegiatanNama || u.judul || '').trim();
  if (judul) out.push(T(judul, { size: fs + 3, bold: true, after: 2 }));
  out.push(T(`Kepada Yth. ${nama}`, { size: fs, after: 1.5 }));
  if (u.salamPembuka) out.push(T(u.salamPembuka, { size: fs - 1, italics: true, after: 1.5 }));
  if (u.pembuka) out.push(T(u.pembuka, { size: fs - 0.5, after: 2 }));
  rincianBaris(u).filter(([l]) => l !== 'Acara').forEach(([l, v]) => out.push(barisLabel(c, l, v, { size: fs, indent: 14, label: 34, after: 0.5, bold: true, baris: 252 })));
  if (u.penutup) out.push(T(u.penutup, { size: fs - 0.5, after: 2, sebelum: 1.5 }));
  const penandaList = (u.ttd || []).filter((x) => x.jabatan || x.nama || x.asetId).slice(0, MAKS_PENANDA);
  if (penandaList.length) {
    const kolom = penandaList.map(() => lebarMm / penandaList.length);
    const blok = penandaList.map((x, i) => {
      const img = tanda.ttd?.[i] || null;
      const stempel = tanda.stempel && u.stempelDi === String(i) ? tanda.stempel : null;
      return blokTtd(c, { jabatan: x.jabatan, nama: x.nama || img?.nama || '', ttd: img, stempel, lebar: Math.min(56, kolom[i] - 4), tinggi: 15, size: uk.mode === 'manual' ? uk.ttd : 10 });
    });
    out.push(tabel(c, lebarMm, kolom, blok));
  }
  return out;
}

export async function wordUndangan({ profil, u, lembaga = [], tanda = {}, logo }) {
  if (kopHilang(u, lembaga)) throw new Error(`Lembaga untuk kop (“${u.atasNama}”) tidak ditemukan lagi (dihapus atau diganti nama). Pilih ulang lembaga atau ganti jenis kop.`);
  const D = await import('docx');
  const kartu = u.format === 'kartu';
  const kertas = kertasDokumen(u, { kartu });
  const tepi = kartu ? null : marginDokumen(u);
  // Kartu: isi berada di dalam bingkai (jarak bingkai 6 mm dari tepi kertas). Surat memakai margin dokumen; margin lama undangan = 18 mm + 6 mm cadangan bawah (sama seperti PDF).
  const margin = kartu ? { kiri: 13, kanan: 13, atas: 13, bawah: 13 } : (tepi ? { ...tepi } : { kiri: 18, kanan: 18, atas: 18, bawah: 24 });
  // Kartu: ukuran otomatis/lama = ukuran kartu lama (isi dibatasi 10 pt agar muat); manual = pilihan admin apa adanya.
  const uk = kartu && ukuranDokumen(u).mode === 'otomatis' ? ukuranDokumen({ ...u, ukuranMode: 'lama' }) : ukuranDokumen(u);
  const batasKartu = uk.mode === 'manual' ? uk.isi : Math.min(uk.isi, ukuranFont(10, u.fontSurat));
  const fs = kartu ? batasKartu : uk.isi;
  const c = siapkan(D, u, uk);
  const lebarMm = kertas.lebar - margin.kiri - margin.kanan;
  const kop = dataKop(profil, u, lembaga);
  const logoMuat = u.tampilLogo === false ? null : (logo !== undefined ? logo : await muatLogo(kop.logoUrl));
  const daftar = penerimaFinal(u);
  const bingkai = (style, size, space) => ({ style, size, color: HIJAU_HEX, space });
  const tambahan = kartu ? {
    borders: {
      pageBorders: { display: D.PageBorderDisplay.ALL_PAGES, offsetFrom: D.PageBorderOffsetFrom.PAGE, zOrder: D.PageBorderZOrder.FRONT },
      pageBorderTop: bingkai(D.BorderStyle.DOUBLE, 12, 17),
      pageBorderRight: bingkai(D.BorderStyle.DOUBLE, 12, 17),
      pageBorderBottom: bingkai(D.BorderStyle.DOUBLE, 12, 17),
      pageBorderLeft: bingkai(D.BorderStyle.DOUBLE, 12, 17),
    },
  } : {};
  const sections = daftar.map((nama) => ({
    properties: { page: halaman(D, kertas, margin, tambahan) },
    children: (kartu ? undanganKartu : undanganSurat)(c, { u, kop, logo: logoMuat, nama, fs, uk, tanda, lebarMm }),
  }));
  const dokumen = new D.Document({
    creator: profil.namaYayasan || 'SIM Yayasan Terpadu',
    title: String(u.acara || u.kegiatanNama || u.judul || 'Undangan'),
    styles: { default: { document: { run: { font: c.latin, size: hp(fs) } } } },
    sections,
  });
  const dasar = dasarNama(u.acara || u.kegiatanNama || u.judul, 'undangan');
  return { blob: await bungkus(D, dokumen), nama: `undangan-${dasar}${daftar.length > 1 ? `-${daftar.length}-penerima` : ''}.docx` };
}
