// Ukuran kertas untuk Surat & Undangan — fungsi murni (tanpa React/Firebase) supaya mudah diuji.
//
// Disimpan di dokumen sebagai `ukuranKertas`:
//   Surat & undangan bentuk surat : 'a4' | 'f4' | 'letter' | 'legal'   (tegak)
//   Undangan bentuk kartu         : 'kartu-a5' | 'kartu-a4'             (mendatar)
// Dokumen lama tanpa isian = ukuran yang dulu dipakai (surat A4, kartu A5 mendatar), jadi hasil cetaknya tidak berubah.
// Id yang tidak dikenal (mis. sisa dari bentuk lain setelah bentuk diganti) juga jatuh ke ukuran awal itu.
//
//   w, h : ukuran TEGAK dalam mm (lebar × tinggi) — Word memakai ini bersama orientasi
//   pdf  : argumen `format` jsPDF (nama bila dikenal jsPDF, selain itu [lebar, tinggi] dalam mm)

export const KERTAS_SURAT = [
  { id: 'a4', label: 'A4 (210 × 297 mm)', w: 210, h: 297, pdf: 'a4' },
  { id: 'f4', label: 'F4 / Folio (215 × 330 mm)', w: 215, h: 330, pdf: [215, 330] },
  { id: 'letter', label: 'Letter (215,9 × 279,4 mm)', w: 215.9, h: 279.4, pdf: 'letter' },
  { id: 'legal', label: 'Legal (215,9 × 355,6 mm)', w: 215.9, h: 355.6, pdf: 'legal' },
];

export const KERTAS_KARTU = [
  { id: 'kartu-a5', label: 'A5 mendatar (210 × 148 mm)', w: 148, h: 210, pdf: 'a5' },
  { id: 'kartu-a4', label: 'A4 mendatar (297 × 210 mm)', w: 210, h: 297, pdf: 'a4' },
];

export const KERTAS_AWAL = { surat: 'a4', kartu: 'kartu-a5' };

export const daftarKertas = (kartu = false) => (kartu ? KERTAS_KARTU : KERTAS_SURAT);

// Ukuran kertas yang dipakai dokumen. `kartu` = undangan berbentuk kartu (mendatar).
// Hasil: { id, label, kartu, orientasi, w, h, lebar, tinggi, formatPdf }
//   lebar/tinggi = ukuran halaman sebenarnya setelah orientasi (mm); formatPdf = opsi untuk `new jsPDF(...)`
export function kertasDokumen(d = {}, { kartu = false } = {}) {
  const daftar = daftarKertas(kartu);
  const k = daftar.find((x) => x.id === d.ukuranKertas) || daftar.find((x) => x.id === (kartu ? KERTAS_AWAL.kartu : KERTAS_AWAL.surat));
  const orientasi = kartu ? 'landscape' : 'portrait';
  return {
    id: k.id, label: k.label, kartu, orientasi, w: k.w, h: k.h,
    lebar: kartu ? k.h : k.w, tinggi: kartu ? k.w : k.h,
    formatPdf: { orientation: orientasi, unit: 'mm', format: k.pdf },
  };
}

// Pilihan awal saat bentuk diganti (surat ⇄ kartu): daftar id kedua bentuk tidak saling cocok.
export const kertasAwal = (kartu = false) => (kartu ? KERTAS_AWAL.kartu : KERTAS_AWAL.surat);

// Peringatan non-fatal untuk editor
export function peringatanKertas(d = {}, { kartu = false } = {}) {
  const k = kertasDokumen(d, { kartu });
  if (kartu) return k.id === 'kartu-a5' ? [] : ['Kartu A4 mendatar lebih lapang, tetapi tidak muat di amplop atau sampul kartu undangan biasa.'];
  if (k.id === 'a4') return [];
  return [`Kertas ${k.id === 'f4' ? 'F4' : k.id === 'letter' ? 'Letter' : 'Legal'} berbeda dari A4. Pastikan printer yang dipakai mencetak ukuran ini; naskah dinas pada umumnya memakai A4.`];
}

export const ringkasKertas = (d = {}, opsi = {}) => kertasDokumen(d, opsi).label;
