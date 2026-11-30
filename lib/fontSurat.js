// Pilihan jenis huruf untuk PDF Surat & Undangan — fungsi murni (tanpa React/Firebase) supaya mudah diuji.
// Font yang dipasang di public/fonts/ adalah font BEBAS LISENSI yang ukurannya (lebar huruf) setara dengan font Microsoft
// yang dituju, jadi pemenggalan baris dan jumlah halaman sama seperti dokumen aslinya. Berkas sudah dipotong ke huruf Latin
// (±20 KB per gaya) karena teks PDF memang dibersihkan ke Latin oleh bersih() di lib/pdfdoc.js.
//   id      : disimpan di dokumen sebagai `fontSurat` ('bawaan' bila kosong/tidak dikenal → tampilan lama tidak berubah)
//   tanam   : false = font bawaan jsPDF (tanpa berkas); true = dimuat dari /fonts/<berkas>-<gaya>.ttf lalu ditanam di PDF
//   skala   : pengali ukuran agar "Sedang" tampak sama besar di tiap font (x-height Times jauh lebih kecil dari Helvetica)
export const FONT_SURAT = [
  { id: 'bawaan', label: 'Arial / Helvetica (bawaan)', keluarga: 'helvetica', tanam: false, skala: 1, catatan: 'Font bawaan PDF, setara Arial.' },
  { id: 'times', label: 'Times New Roman', keluarga: 'ybmg-times', tanam: true, berkas: 'times', skala: 1.1, catatan: 'Memakai Liberation Serif: lebar hurufnya sama persis dengan Times New Roman.' },
  { id: 'calibri', label: 'Calibri', keluarga: 'ybmg-calibri', tanam: true, berkas: 'calibri', skala: 1.05, catatan: 'Memakai Carlito: lebar hurufnya sama persis dengan Calibri.' },
  { id: 'cambria', label: 'Cambria', keluarga: 'ybmg-cambria', tanam: true, berkas: 'cambria', skala: 1.05, catatan: 'Memakai Caladea: lebar hurufnya sama persis dengan Cambria.' },
  { id: 'verdana', label: 'Verdana (padanan: DejaVu Sans)', keluarga: 'ybmg-verdana', tanam: true, berkas: 'verdana', skala: 0.95, catatan: 'Verdana asli berlisensi dan tidak bisa dipasang. Dipakai DejaVu Sans: mirip, tetapi bukan Verdana, jadi pemenggalan baris bisa sedikit berbeda dari dokumen Word.' },
  { id: 'courier', label: 'Courier New', keluarga: 'ybmg-courier', tanam: true, berkas: 'courier', skala: 1, catatan: 'Memakai Liberation Mono: lebar hurufnya sama persis dengan Courier New.' },
];

// Gaya yang dipakai pembuat PDF (normal/bold/italic/bolditalic) → akhiran nama berkas
export const GAYA_FONT = [['normal', 'regular'], ['bold', 'bold'], ['italic', 'italic'], ['bolditalic', 'bolditalic']];

// id tidak dikenal / kosong (surat lama, data rusak) → font bawaan
export const cariFont = (id) => FONT_SURAT.find((f) => f.id === id) || FONT_SURAT[0];

export const urlFont = (f, akhiran) => `/fonts/${f.berkas}-${akhiran}.ttf`;

// Ukuran dasar (pt) × skala font, dibulatkan 0,1 pt
export const ukuranFont = (dasar, id) => Math.round(dasar * cariFont(id).skala * 10) / 10;
