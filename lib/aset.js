// Tanda tangan & stempel untuk PDF. Disimpan sebagai PNG transparan (data URL) di koleksi `aset_dokumen`,
// yang HANYA bisa dibaca admin dan ditulis pemilik (lihat firestore.rules). Sengaja tidak memakai
// `settings` (terbuka untuk publik) maupun Cloudinary (URL publik): tanda tangan & stempel yang bocor bisa dipalsukan.
import { addDoc, collection, deleteDoc, doc, getDocs, serverTimestamp, updateDoc } from 'firebase/firestore';
import { getAuthInstance, getDb } from './firebase';
import { MAKS_DATA_URL, hapusLatarPiksel, kotakIsi } from './ttd';

const KOLEKSI = 'aset_dokumen';
let cache = null; // [{id, jenis, label, nama, jabatan, lembaga, data, w, h}]

export async function daftarAset(paksa = false) {
  if (cache && !paksa) return cache;
  const s = await getDocs(collection(getDb(), KOLEKSI));
  cache = s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => `${a.jenis}${a.label}`.localeCompare(`${b.jenis}${b.label}`));
  return cache;
}

export async function simpanAset({ jenis, label, nama = '', jabatan = '', lembaga = '', data, w, h }) {
  const ref = await addDoc(collection(getDb(), KOLEKSI), {
    jenis, label: String(label).trim(), nama: String(nama).trim(), jabatan: String(jabatan).trim(), lembaga, data, w, h,
    createdAt: serverTimestamp(), createdBy: getAuthInstance().currentUser?.email || '',
  });
  cache = null;
  return ref.id;
}

export async function ubahAset(id, patch) {
  await updateDoc(doc(getDb(), KOLEKSI, id), patch);
  cache = null;
}

export async function hapusAset(id) {
  await deleteDoc(doc(getDb(), KOLEKSI, id));
  cache = null;
}

// ---- Pengolahan foto di browser ----
const muatGambar = (file) => new Promise((resolve, reject) => {
  const url = URL.createObjectURL(file);
  const img = new window.Image();
  img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
  img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('File bukan gambar yang valid')); };
  img.src = url;
});

// Baca foto, kecilkan (maks `sisi` px), kembalikan piksel asli untuk diproses ulang saat slider digeser.
export async function bacaFoto(file, sisi = 700) {
  const img = await muatGambar(file);
  const sk = Math.min(1, sisi / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * sk));
  const h = Math.max(1, Math.round(img.naturalHeight * sk));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  c.getContext('2d').drawImage(img, 0, 0, w, h);
  return { w, h, px: c.getContext('2d').getImageData(0, 0, w, h).data };
}

// Terapkan penghapusan latar + pangkas → { data: 'data:image/png;base64,…', w, h }. Memperkecil bertahap bila terlalu besar.
export function olahAset({ w, h, px }, { hapusLatar = true, ambang = 200 } = {}) {
  const salin = new Uint8ClampedArray(px);
  if (hapusLatar) hapusLatarPiksel(salin, ambang);
  const kotak = kotakIsi(salin, w, h) || { x: 0, y: 0, w, h };
  const asal = document.createElement('canvas');
  asal.width = w;
  asal.height = h;
  asal.getContext('2d').putImageData(new ImageData(salin, w, h), 0, 0);
  let skala = 1;
  for (let i = 0; i < 5; i += 1) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(kotak.w * skala));
    c.height = Math.max(1, Math.round(kotak.h * skala));
    c.getContext('2d').drawImage(asal, kotak.x, kotak.y, kotak.w, kotak.h, 0, 0, c.width, c.height);
    const data = c.toDataURL('image/png');
    if (data.length <= MAKS_DATA_URL) return { data, w: c.width, h: c.height };
    skala *= 0.75;
  }
  throw new Error('Gambar terlalu rumit untuk disimpan. Foto ulang dengan latar polos dan pencahayaan merata.');
}

// ---- Dipakai saat membuat PDF ----
// pilih = { slot: asetId, ... } → { slot: {data,w,h,nama,jabatan,label} } (slot yang gagal/kosong dilewati).
// Admin saja yang bisa membaca koleksi ini; di halaman publik pemanggilan gagal → PDF dibuat tanpa tanda tangan.
export async function siapkanTanda(pilih = {}) {
  const hasil = {};
  const ids = Object.entries(pilih).filter(([k, v]) => v && k !== 'stempelDi');
  if (!ids.length) return hasil;
  let semua = [];
  try { semua = await daftarAset(); } catch (e) { return hasil; }
  ids.forEach(([slot, id]) => {
    const a = semua.find((x) => x.id === id);
    if (a?.data) hasil[slot] = { data: a.data, w: a.w, h: a.h, nama: a.nama || '', jabatan: a.jabatan || '', label: a.label || '' };
  });
  if (pilih.stempelDi) hasil.stempelDi = pilih.stempelDi;
  return hasil;
}

// Ingat pilihan terakhir di browser ini supaya tidak memilih ulang tiap kali (hanya ID aset, bukan gambarnya).
export const bacaPilihan = (kunci) => {
  try { return JSON.parse(localStorage.getItem(`ybmg_ttd_${kunci}`) || '{}') || {}; } catch (e) { return {}; }
};
export const ingatPilihan = (kunci, nilai) => {
  try { localStorage.setItem(`ybmg_ttd_${kunci}`, JSON.stringify(nilai)); } catch (e) { /* abaikan */ }
};
