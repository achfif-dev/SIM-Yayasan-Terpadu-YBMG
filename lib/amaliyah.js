// Amaliyah & Dzikir: kumpulan dokumen PDF (wirid, dzikir harian, doa, dll.) yang bisa dibaca langsung atau diunduh pengunjung.
// Satu dokumen Firestore (koleksi `amaliyah`) = satu PDF. Berkas PDF-nya TIDAK di Firestore, melainkan di Cloudinary
// (sama seperti lampiran PDF berita), sehingga yang tersimpan hanya judul, kategori, keterangan, dan URL.
//
// Skema dokumen:
//   judul, kategori ('Amaliyah' | 'Dzikir' | 'Doa' | 'Lainnya'), keterangan (opsional),
//   pdfUrl (https Cloudinary), urutan (angka kecil = di atas), tampil ('Ya' | 'Tidak')
// Fungsi di sini murni (tanpa Firebase/DOM) agar mudah diuji.
import { pdfAman, urlUnduhPdf } from './pengumuman';

export const KATEGORI_AMAL = ['Amaliyah', 'Dzikir', 'Doa', 'Lainnya'];
export const AMAL_LIMIT = 50; // batas dokumen yang dibaca per pemuatan (1 dokumen = 1 baca Firestore)

// URL untuk dibaca (pembaca di halaman / tab baru) dan untuk diunduh (paksa unduh). '' bila bukan URL Cloudinary yang sah.
export const pdfBaca = (d) => pdfAman(d?.pdfUrl);
export const pdfUnduh = (d) => urlUnduhPdf(d?.pdfUrl);

// Dokumen yang boleh tampil di beranda: punya PDF sah dan tidak disembunyikan admin
export const layak = (d) => !!pdfBaca(d) && d?.tampil !== 'Tidak';

const noUrut = (d) => (Number.isFinite(Number(d?.urutan)) ? Number(d.urutan) : 0);
export const urutkan = (list) => [...(list || [])].sort((a, b) => noUrut(a) - noUrut(b) || String(a?.judul || '').localeCompare(String(b?.judul || ''), 'id'));

// Kategori yang benar-benar dipakai, mengikuti urutan KATEGORI_AMAL (kategori tak dikenal dianggap 'Lainnya')
export const kategoriDipakai = (list) => {
  const ada = new Set((list || []).map((d) => (KATEGORI_AMAL.includes(d?.kategori) ? d.kategori : 'Lainnya')));
  return KATEGORI_AMAL.filter((k) => ada.has(k));
};
export const kategoriDari = (d) => (KATEGORI_AMAL.includes(d?.kategori) ? d.kategori : 'Lainnya');
export const saring = (list, kategori) => (!kategori || kategori === 'Semua' ? list : (list || []).filter((d) => kategoriDari(d) === kategori));
