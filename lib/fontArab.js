// Pilihan font Arab untuk PDF Surat & Undangan (dan font tampilan aplikasi: Amiri, lihat app/globals.css).
// Berkas di public/fonts/arab-<berkas>-<regular|bold>.woff2 = subset huruf Arab (fitur tata letak dipertahankan supaya huruf
// menyambung dan harakat tepat). Dimuat HANYA bila teks memuat huruf Arab.
//   skala : pengali ukuran terhadap huruf Latin di baris yang sama (huruf Arab tampak lebih kecil pada pt yang sama) — perkiraan visual
export const FONT_ARAB = [
  { id: 'amiri', label: 'Amiri (naskh klasik, bawaan)', keluarga: 'YBMG Arab Amiri', berkas: 'arab-amiri', skala: 1.3 },
  { id: 'scheherazade', label: 'Scheherazade New (naskh, jelas dibaca)', keluarga: 'YBMG Arab Scheherazade', berkas: 'arab-scheherazade', skala: 1.2 },
  { id: 'naskh', label: 'Noto Naskh Arabic (naskh modern)', keluarga: 'YBMG Arab Naskh', berkas: 'arab-naskh', skala: 1.2 },
  { id: 'lateef', label: 'Lateef (naskh ringkas)', keluarga: 'YBMG Arab Lateef', berkas: 'arab-lateef', skala: 1.45 },
  { id: 'kufi', label: 'Noto Kufi Arabic (kufi, cocok untuk judul)', keluarga: 'YBMG Arab Kufi', berkas: 'arab-kufi', skala: 1.05 },
];
export const GAYA_ARAB = ['regular', 'bold'];
// id kosong / tidak dikenal → Amiri
export const cariFontArab = (id) => FONT_ARAB.find((f) => f.id === id) || FONT_ARAB[0];
export const urlFontArab = (f, gaya) => `/fonts/${f.berkas}-${gaya}.woff2`;
