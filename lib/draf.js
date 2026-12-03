// Draf isian panel admin + tab aktif: bertahan saat halaman di-refresh (murni, tanpa React/Firebase).
//
// Disimpan di sessionStorage: ikut hidup saat refresh, hilang saat tab ditutup atau admin menekan Keluar.
// Itu sengaja: draf bisa memuat data donatur/surat, jadi tidak ditinggalkan di perangkat bersama.
// Awalan kunci SENGAJA bukan 'ybmg_cache_' agar clearCache() (dipanggil setiap simpan) tidak ikut menghapus draf.
// Kunci diberi UID admin, jadi akun lain di tab yang sama tidak melihat draf akun sebelumnya.
const AWALAN = 'ybmg_draf_';
const KUNCI_TAB = 'ybmg_admin_tab';
const MASA_MS = 12 * 60 * 60 * 1000; // draf lebih tua dari 12 jam dianggap basi
const MAKS_KARAKTER = 1500000; // sessionStorage ±5 juta karakter untuk semua kunci; lewati draf yang terlalu besar
const VERSI = 1;

let lingkup = '';
let gudangUji = null;

// Dipanggil sekali setelah login admin tervalidasi, sebelum komponen form dipasang.
export const aturLingkup = (uid) => { lingkup = String(uid || ''); };
// Hanya untuk pengujian: ganti sessionStorage dengan objek tiruan (null = pakai sessionStorage asli).
export const aturGudang = (g) => { gudangUji = g; };

const gudang = () => {
  if (gudangUji) return gudangUji;
  try { return typeof window !== 'undefined' ? window.sessionStorage : null; } catch (e) { return null; }
};
const kunciPenuh = (kunci) => `${AWALAN}${lingkup}:${kunci}`;

// JSON dengan urutan kunci objek yang pasti: dua objek berisi sama selalu menghasilkan teks sama,
// jadi perbandingan "isian berubah dari keadaan tersimpan?" tidak terkecoh urutan properti.
export function sidik(nilai) {
  const urut = (v) => {
    if (Array.isArray(v)) return v.map(urut);
    if (v && typeof v === 'object') return Object.fromEntries(Object.keys(v).sort().map((k) => [k, urut(v[k])]));
    return v;
  };
  return JSON.stringify(urut(nilai));
}

// Metadata server (Timestamp) dibuang dari draf: Timestamp yang melewati JSON berubah menjadi objek biasa
// {seconds, nanoseconds} dan akan merusak createdAt dokumen lama bila ikut tersimpan ulang.
export const tanpaMeta = (d) => {
  const { id: _i, createdAt: _c, createdBy: _cb, updatedAt: _u, updatedBy: _ub, ...isi } = d || {}; // eslint-disable-line no-unused-vars
  return isi;
};

export function bacaDraf(kunci) {
  const g = gudang();
  if (!g) return null;
  try {
    const mentah = g.getItem(kunciPenuh(kunci));
    if (!mentah) return null;
    const j = JSON.parse(mentah);
    if (!j || j.v !== VERSI || typeof j.t !== 'number' || Date.now() - j.t > MASA_MS) { g.removeItem(kunciPenuh(kunci)); return null; }
    return j.d ?? null;
  } catch (e) { return null; }
}

// true bila tersimpan. Gagal diam-diam (penyimpanan penuh / mode privat) → aplikasi tetap jalan, hanya tanpa draf.
export function simpanDraf(kunci, data) {
  const g = gudang();
  if (!g) return false;
  try {
    const teks = JSON.stringify({ v: VERSI, t: Date.now(), d: data });
    if (teks.length > MAKS_KARAKTER) { g.removeItem(kunciPenuh(kunci)); return false; }
    g.setItem(kunciPenuh(kunci), teks);
    return true;
  } catch (e) { return false; }
}

export function hapusDraf(kunci) {
  try { gudang()?.removeItem(kunciPenuh(kunci)); } catch (e) { /* abaikan */ }
}

// Dipanggil saat Keluar: buang semua draf (semua akun) dan tab terakhir di tab browser ini.
export function hapusSemuaDraf() {
  const g = gudang();
  if (!g) return;
  try {
    const hapus = [];
    for (let i = 0; i < g.length; i += 1) { const k = g.key(i); if (k && (k.startsWith(AWALAN) || k === KUNCI_TAB)) hapus.push(k); }
    hapus.forEach((k) => g.removeItem(k));
  } catch (e) { /* abaikan */ }
}

// ---------- Tab aktif ----------
// Sumber utama: hash URL (/admin#kas) → bisa di-bookmark dan selamat dari refresh. Cadangan: sessionStorage.
export const tabDariHash = (hash, valid) => {
  const id = String(hash || '').replace(/^#/, '');
  return valid.includes(id) ? id : null;
};

export function bacaTabAwal(valid) {
  if (typeof window === 'undefined') return null;
  const dariHash = tabDariHash(window.location.hash, valid);
  if (dariHash) return dariHash;
  try { const t = gudang()?.getItem(KUNCI_TAB); return valid.includes(t) ? t : null; } catch (e) { return null; }
}

export function simpanTab(id) {
  try { gudang()?.setItem(KUNCI_TAB, id); } catch (e) { /* abaikan */ }
  try {
    if (typeof window !== 'undefined' && window.location.hash !== `#${id}`) {
      // replaceState: tidak menambah riwayat browser dan tidak memicu scroll/muat ulang
      window.history.replaceState(window.history.state, '', `${window.location.pathname}${window.location.search}#${id}`);
    }
  } catch (e) { /* abaikan */ }
}
