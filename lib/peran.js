// Peran admin (murni, tanpa Firebase). Disimpan di dokumen `admins/<email>` field `peran`; kosong = 'penuh' (kompatibel dengan admin lama).
// PENEGAKAN SEBENARNYA ada di firestore.rules (isBendahara / isKonten); fungsi ini hanya menyembunyikan tab yang pasti ditolak rules.
export const PERAN = [
  { id: 'penuh', label: 'Penuh (semua menu)' },
  { id: 'bendahara', label: 'Bendahara (Kas & Donatur)' },
  { id: 'humas', label: 'Humas (Identitas & konten situs)' },
];
export const PERAN_ID = PERAN.map((p) => p.id);
const IZIN = { pemilik: ['kas', 'konten'], penuh: ['kas', 'konten'], bendahara: ['kas'], humas: ['konten'] };

export const normPeran = (p) => (PERAN_ID.includes(p) ? p : 'penuh');
export const labelPeran = (p) => PERAN.find((x) => x.id === normPeran(p))?.label || 'Penuh';
// izin: 'kas' | 'konten' | undefined (undefined = semua admin)
export const bolehTab = (izin, peran) => !izin || (IZIN[peran] || IZIN.penuh).includes(izin);
