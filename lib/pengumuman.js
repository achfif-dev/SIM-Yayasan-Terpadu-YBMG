// Berbagi pengumuman: tautan publik per pengumuman (/pengumuman?id=...), teks siap kirim, dan tautan WhatsApp/Facebook.
// Fungsi murni (tanpa Firebase/DOM) agar mudah diuji; bagian yang menyentuh browser ada di components/BagikanPengumuman.jsx.

const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

// ID dokumen Firestore dibersihkan sama seperti di app/laporan/page.js
export const idAman = (id) => String(id || '').replace(/[^A-Za-z0-9_-]/g, '');

export const tglPengumuman = (s) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ''));
  return m ? `${+m[3]} ${BULAN[+m[2] - 1]} ${m[1]}` : '';
};

// origin = mis. "https://ybmg.vercel.app" (tanpa garis miring di akhir)
export const urlPengumuman = (id, origin = '') => `${String(origin || '').replace(/\/+$/, '')}/pengumuman?id=${encodeURIComponent(idAman(id))}`;

// Potong di batas kata, tambahkan "…" bila terpotong. Spasi/baris baru dipadatkan (untuk deskripsi pratinjau tautan).
export function ringkas(teks, maks = 160) {
  const t = String(teks || '').replace(/\s+/g, ' ').trim();
  if (t.length <= maks) return t;
  const p = t.slice(0, maks);
  const sp = p.lastIndexOf(' ');
  return `${(sp > maks * 0.6 ? p.slice(0, sp) : p).replace(/[\s.,;:!?-]+$/, '')}…`;
}

// Teks WhatsApp: judul tebal, tanggal · lembaga, ringkasan isi, tautan baca selengkapnya, nama yayasan.
export function teksPengumuman(a, { namaYayasan = '', statusHukum = '', link = '', maks = 400 } = {}) {
  const info = [tglPengumuman(a?.tanggal), a?.lembaga || 'Umum'].filter(Boolean).join(' · ');
  const baris = [`${a?.sematkan === 'Ya' ? '📌 ' : '📢 '}*${String(a?.judul || 'Pengumuman').trim()}*`, info];
  const isi = String(a?.isi || '').trim();
  if (isi) baris.push('', isi.length > maks ? `${ringkas(isi, maks)}` : isi);
  if (link) baris.push('', `Selengkapnya: ${link}`);
  const kaki = [namaYayasan && `— ${namaYayasan}`, statusHukum].filter(Boolean);
  if (kaki.length) baris.push('', ...kaki);
  return baris.join('\n');
}

export const waPengumumanUrl = (teks) => `https://wa.me/?text=${encodeURIComponent(teks)}`;
export const fbPengumumanUrl = (link) => `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(link)}`;
export const telegramPengumumanUrl = (link, teks = '') => `https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(teks)}`;
