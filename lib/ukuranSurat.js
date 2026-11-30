// Ukuran huruf per bagian untuk PDF Surat & Undangan — fungsi murni (tanpa React/Firebase) supaya mudah diuji.
//
// Tiga mode (disimpan di dokumen sebagai `ukuranMode`):
//   'otomatis' : ukuran mengikuti kelaziman/ketentuan persuratan (lihat OTOMATIS). Angka = ukuran SEBENARNYA dalam pt,
//                tanpa pengali skala font (12 pt di Times New Roman tetap 12 pt).
//   'manual'   : admin memilih sendiri tiap bagian: isi, judul, kop, penandatangan, tembusan (ukuranIsi, ukuranJudul, ...).
//   'lama'     : pilihan Kecil / Sedang / Besar (`ukuranHuruf`) seperti sebelum fitur ini ada. Dokumen lama yang belum punya
//                `ukuranMode` dibaca sebagai 'lama' agar surat yang sudah dibuat tidak berubah tampilannya.
//
// Dasar ukuran otomatis: Peraturan ANRI No. 5 Tahun 2021 (Pedoman Umum Tata Naskah Dinas) Pasal 76 menetapkan isi naskah dinas
// korespondensi memakai huruf Arial ukuran 12. Ukuran kop tidak diatur di teks peraturan itu; kementerian (mis. Permendikbud
// 74/2015) memakai 16 / 14 / 12 untuk nama instansi / unit / alamat. Untuk yayasan (bukan instansi pemerintah) dipakai nama kop 14
// dan alamat 10 agar kop tetap muat dalam dua-tiga baris. Ukuran tembusan & nomor halaman tidak diatur → 11 dan 9.
import { ukuranFont } from './fontSurat';

export const MODE_UKURAN = [
  ['otomatis', 'Otomatis (sesuai ketentuan persuratan)'],
  ['manual', 'Manual (pilih per bagian)'],
  ['lama', 'Sederhana (Kecil / Sedang / Besar)'],
];

// Ukuran otomatis (pt)
export const OTOMATIS = { isi: 12, judul: 12, kop: 14, kopInfo: 10, ttd: 12, tembusan: 11 };

// Bagian yang bisa diatur manual. `kunci` = nama isian di dokumen; `daftar` = pilihan yang ditawarkan (pt).
const rentang = (a, b, langkah = 0.5) => { const o = []; for (let x = a; x <= b + 1e-9; x += langkah) o.push(Math.round(x * 10) / 10); return o; };
export const BAGIAN_UKURAN = [
  { id: 'isi', kunci: 'ukuranIsi', label: 'Isi surat', bantuan: 'Salam, pembuka, isi, rincian, penutup. Ketentuan umum: 12 pt.', daftar: rentang(9, 16) },
  { id: 'judul', kunci: 'ukuranJudul', label: 'Judul surat', bantuan: 'Mis. SURAT TUGAS / UNDANGAN (tebal, di tengah).', daftar: rentang(10, 18) },
  { id: 'kop', kunci: 'ukuranKop', label: 'Kop (nama lembaga)', bantuan: 'Baris alamat/kontak/status di bawahnya ikut mengecil otomatis (±70%).', daftar: rentang(10, 20) },
  { id: 'ttd', kunci: 'ukuranTtd', label: 'Penandatangan', bantuan: 'Jabatan, nama, "Mengetahui", tanggal di atas tanda tangan.', daftar: rentang(9, 14) },
  { id: 'tembusan', kunci: 'ukuranTembusan', label: 'Tembusan', bantuan: 'Daftar tembusan di kiri bawah.', daftar: rentang(8, 13) },
];

// Nilai awal manual = ukuran otomatis (supaya berpindah ke manual tidak membuat tampilan melompat)
export const manualAwal = () => ({
  ukuranIsi: OTOMATIS.isi, ukuranJudul: OTOMATIS.judul, ukuranKop: OTOMATIS.kop, ukuranTtd: OTOMATIS.ttd, ukuranTembusan: OTOMATIS.tembusan,
});

const KECIL_BESAR = { kecil: 9.5, sedang: 10.5, besar: 11.5 }; // dasar mode 'lama' (sebelum dikali skala font)

// Angka valid dalam rentang bagian; tidak valid/di luar rentang → dijepit / nilai otomatis
export function jepit(bagian, nilai) {
  const b = BAGIAN_UKURAN.find((x) => x.id === bagian);
  const n = Number(nilai);
  if (!b || !Number.isFinite(n)) return OTOMATIS[bagian];
  const [min, maks] = [b.daftar[0], b.daftar[b.daftar.length - 1]];
  return Math.round(Math.min(maks, Math.max(min, n)) * 10) / 10;
}

// Mode efektif: dokumen tanpa `ukuranMode` (dibuat sebelum fitur ini) = 'lama'; nilai tidak dikenal = 'otomatis'
export function modeUkuran(d = {}) {
  if (d.ukuranMode === undefined || d.ukuranMode === null || d.ukuranMode === '') return 'lama';
  return MODE_UKURAN.some(([v]) => v === d.ukuranMode) ? d.ukuranMode : 'otomatis';
}

// Ukuran kop baris kedua dst. (status hukum, alamat, kontak) dari ukuran nama kop
export const ukuranKopInfo = (kop) => Math.max(8, Math.round(kop * 0.7 * 2) / 2);

// Hasil akhir yang dipakai pembuat PDF (semua dalam pt):
//   { mode, isi, judul, kop, kopInfo, ttd, tembusan, skalaLabel }
//   skalaLabel = pengali lebar kolom "label : isi" supaya label tidak terlalu sering turun baris pada huruf besar.
export function ukuranDokumen(d = {}) {
  const mode = modeUkuran(d);
  if (mode === 'lama') {
    // Persis perilaku lama: ukuran dasar × skala font; kop 14/8,5 dan penandatangan 10 tetap
    const isi = ukuranFont(KECIL_BESAR[d.ukuranHuruf] || KECIL_BESAR.sedang, d.fontSurat);
    return { mode, isi, judul: isi + 2.5, kop: 14, kopInfo: 8.5, ttd: 10, tembusan: isi - 1.5, skalaLabel: 1 };
  }
  const v = mode === 'manual'
    ? { isi: jepit('isi', d.ukuranIsi), judul: jepit('judul', d.ukuranJudul), kop: jepit('kop', d.ukuranKop), ttd: jepit('ttd', d.ukuranTtd), tembusan: jepit('tembusan', d.ukuranTembusan) }
    : { isi: OTOMATIS.isi, judul: OTOMATIS.judul, kop: OTOMATIS.kop, ttd: OTOMATIS.ttd, tembusan: OTOMATIS.tembusan };
  return { mode, ...v, kopInfo: mode === 'manual' ? ukuranKopInfo(v.kop) : OTOMATIS.kopInfo, skalaLabel: Math.max(1, v.isi / 10.5) };
}

// Ringkasan untuk ditampilkan di editor: "Isi 12 pt · Judul 12 pt · Kop 14/10 pt · …"
export function ringkasUkuran(d = {}) {
  const u = ukuranDokumen(d);
  const f = (x) => String(x).replace('.', ',');
  return `Isi ${f(u.isi)} pt · Judul ${f(u.judul)} pt · Kop ${f(u.kop)}/${f(u.kopInfo)} pt · Penandatangan ${f(u.ttd)} pt · Tembusan ${f(u.tembusan)} pt`;
}

// Peringatan non-fatal (editor): ukuran yang menyimpang dari kelaziman surat resmi
export function peringatanUkuran(d = {}) {
  const u = ukuranDokumen(d);
  const w = [];
  if (u.mode === 'lama' && u.isi < 11.5) w.push(`Isi surat ${String(u.isi).replace('.', ',')} pt, di bawah ukuran lazim surat resmi (12 pt). Pilih mode Otomatis untuk menyesuaikan.`);
  else if (u.mode === 'manual' && u.isi < 11) w.push(`Isi surat ${String(u.isi).replace('.', ',')} pt lebih kecil dari ukuran lazim surat resmi (12 pt).`);
  if (u.mode === 'manual' && u.kop < u.isi) w.push('Ukuran nama pada kop lebih kecil dari isi surat; lazimnya kop lebih besar daripada isi.');
  return w;
}


// ---------- Margin halaman (surat & undangan A4) ----------
// marginMode: 'anri' | 'manual' | 'lama'. Tanpa isian (dokumen lama) = 'lama' = margin simetris lama (surat 20 mm, undangan 18 mm).
// 'anri' = Peraturan ANRI No. 5/2021 Pasal 78: kiri min. 3 cm, kanan min. 2 cm, atas 2 cm tanpa kop, bawah min. 2,5 cm.
export const MODE_MARGIN = [
  ['anri', 'Otomatis (sesuai ketentuan: kiri 3, kanan 2, atas 2, bawah 2,5 cm)'],
  ['manual', 'Manual (mm)'],
  ['lama', 'Sederhana (rata 20 mm di semua sisi)'],
];
export const MARGIN_ANRI = { kiri: 30, kanan: 20, atas: 20, bawah: 25 };
export const MARGIN_MIN_ANRI = MARGIN_ANRI; // batas bawah menurut ketentuan
export const BATAS_MARGIN = { kiri: [15, 45], kanan: [10, 45], atas: [10, 45], bawah: [15, 45] }; // rentang yang diterima (mm)
export const KUNCI_MARGIN = { kiri: 'marginKiri', kanan: 'marginKanan', atas: 'marginAtas', bawah: 'marginBawah' };

export function modeMargin(d = {}) {
  if (d.marginMode === undefined || d.marginMode === null || d.marginMode === '') return 'lama';
  return MODE_MARGIN.some(([v]) => v === d.marginMode) ? d.marginMode : 'anri';
}

const jepitMm = (sisi, nilai) => {
  const n = Number(nilai);
  const [min, maks] = BATAS_MARGIN[sisi];
  return Number.isFinite(n) && nilai !== '' && nilai !== null ? Math.round(Math.min(maks, Math.max(min, n)) * 2) / 2 : MARGIN_ANRI[sisi];
};

// null = pakai margin lama (Kertas memakai margin simetris bawaannya); selain itu { kiri, kanan, atas, bawah } dalam mm
export function marginDokumen(d = {}) {
  const mode = modeMargin(d);
  if (mode === 'lama') return null;
  if (mode === 'anri') return { ...MARGIN_ANRI };
  return { kiri: jepitMm('kiri', d.marginKiri), kanan: jepitMm('kanan', d.marginKanan), atas: jepitMm('atas', d.marginAtas), bawah: jepitMm('bawah', d.marginBawah) };
}

export const manualMarginAwal = () => ({ marginKiri: MARGIN_ANRI.kiri, marginKanan: MARGIN_ANRI.kanan, marginAtas: MARGIN_ANRI.atas, marginBawah: MARGIN_ANRI.bawah });

export function peringatanMargin(d = {}) {
  const m = marginDokumen(d);
  if (!m) return ['Margin 20 mm di semua sisi. Ketentuan persuratan (ANRI): kiri min. 3 cm, kanan min. 2 cm, bawah min. 2,5 cm. Pilih mode Otomatis untuk menyesuaikan.'];
  const k = ['kiri', 'kanan', 'atas', 'bawah'].filter((x) => m[x] < MARGIN_MIN_ANRI[x]);
  return k.length ? [`Margin ${k.join(', ')} di bawah ketentuan (kiri 30, kanan 20, atas 20, bawah 25 mm).`] : [];
}
