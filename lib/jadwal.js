// Program yayasan/unit, jadwal Jumat, dan imam rawatib (murni, tanpa Firebase).
export const JENIS_PROGRAM = ['Program', 'Kegiatan'];
export const STATUS_PROGRAM = ['Berjalan', 'Rencana', 'Selesai'];
export const WAKTU = ['Subuh', 'Dzuhur', 'Ashar', 'Maghrib', 'Isya'];
export const HARI_PEKAN = [['1', 'Senin'], ['2', 'Selasa'], ['3', 'Rabu'], ['4', 'Kamis'], ['5', 'Jumat'], ['6', 'Sabtu'], ['0', 'Ahad']];
export const MASJID_UTAMA = 'Masjid utama';

const teks = (v) => String(v || '').trim();
const hariDari = (r) => (Array.isArray(r.hari) && r.hari.length ? r.hari.map(String) : HARI_PEKAN.map(([v]) => v));
const utc = (s) => (/^\d{4}-\d{2}-\d{2}$/.test(s || '') ? new Date(`${s}T00:00:00Z`) : null);
const iso = (d) => d.toISOString().slice(0, 10);

export const isJumat = (s) => { const d = utc(s); return !!d && !Number.isNaN(d.getTime()) && iso(d) === s && d.getUTCDay() === 5; };
export const tanggalPanjang = (s) => (utc(s) ? utc(s).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : '');

export function validasiJumat(f, daftar = [], editId = null) {
  if (!isJumat(f.tanggal)) return 'Tanggal harus hari Jumat';
  if (daftar.some((x) => x.id !== editId && x.tanggal === f.tanggal && teks(x.lembaga) === teks(f.lembaga))) {
    return 'Jadwal Jumat untuk tanggal dan masjid ini sudah ada. Edit yang sudah ada.';
  }
  return '';
}

export function validasiRawatib(f, daftar = [], editId = null) {
  if (!teks(f.imam)) return 'Nama imam wajib diisi';
  const hari = hariDari(f);
  const bentrok = daftar.find((x) => x.id !== editId && x.waktu === f.waktu && teks(x.lembaga) === teks(f.lembaga)
    && hariDari(x).some((h) => hari.includes(h)));
  return bentrok ? `Bentrok: ${f.waktu} pada hari tersebut sudah diisi ${bentrok.imam}` : '';
}

// Satu nama per baris (atau dipisah titik koma); koma dibiarkan karena dipakai pada gelar
export const daftarNama = (s) => String(s || '').split(/[\n;]+/).map(teks).filter(Boolean);

// Giliran berputar mulai `mulai` (harus Jumat) selama `pekan` pekan (maks 53)
export function susunGiliran({ mulai, pekan, khatib = [], imam = [], muadzin = [] }) {
  if (!isJumat(mulai)) return [];
  const n = Math.min(53, Math.max(0, Math.floor(Number(pekan) || 0)));
  const ambil = (arr, i) => (arr.length ? arr[i % arr.length] : '');
  return Array.from({ length: n }, (_, i) => {
    const d = utc(mulai);
    d.setUTCDate(d.getUTCDate() + i * 7);
    return { tanggal: iso(d), khatib: ambil(khatib, i), imam: ambil(imam, i), muadzin: ambil(muadzin, i) };
  });
}

export const jumatMendatang = (list = [], hariIni, n = 6) => list
  .filter((x) => String(x.tanggal || '') >= hariIni)
  .sort((a, b) => a.tanggal.localeCompare(b.tanggal) || teks(a.lembaga).localeCompare(teks(b.lembaga)))
  .slice(0, n);

// [{ masjid, baris: [{ waktu, sel: [{ hari, imam, badal }] }] }]
export function susunRawatib(list = []) {
  const masjid = [...new Set(list.map((x) => teks(x.lembaga)))].sort();
  return masjid.map((m) => ({
    masjid: m || MASJID_UTAMA,
    baris: WAKTU.map((waktu) => ({
      waktu,
      sel: HARI_PEKAN.map(([v, hari]) => {
        const r = list.find((x) => teks(x.lembaga) === m && x.waktu === waktu && hariDari(x).includes(v));
        return { hari, imam: r?.imam || '', badal: r?.badal || '' };
      }),
    })),
  }));
}

// Kelompokkan program: yayasan dulu, lalu lembaga dan sub unitnya (`opsi` = hasil opsiLembaga)
export function kelompokProgram(programs = [], opsi = []) {
  const tampil = programs.filter((p) => p.tampil !== 'Tidak')
    .sort((a, b) => (a.urutan || 0) - (b.urutan || 0) || teks(a.judul).localeCompare(teks(b.judul)));
  const nama = ['', ...opsi.map((o) => o.nama)];
  tampil.forEach((p) => { if (!nama.includes(teks(p.lembaga))) nama.push(teks(p.lembaga)); });
  return nama.map((n) => ({
    nama: n || 'Yayasan', anak: !!opsi.find((o) => o.nama === n)?.anak, items: tampil.filter((p) => teks(p.lembaga) === n),
  })).filter((g) => g.items.length);
}

// --- Keterkaitan Program ↔ Kegiatan & Rutin (lewat `programId`, aman bila nama program diganti) ---
export const tertaut = (programId, list = []) => list.filter((x) => x.programId === programId);

// Kegiatan/rutin yang terhubung selalu memakai lembaga programnya
export const lembagaDariProgram = (data, programs = []) => {
  const p = programs.find((x) => x.id === data.programId);
  return p ? { lembaga: p.lembaga || '' } : {};
};

export const perluSinkron = (programs = [], list = []) => list.flatMap((x) => {
  const p = programs.find((y) => y.id === x.programId);
  return p && (x.lembaga || '') !== (p.lembaga || '') ? [{ id: x.id, lembaga: p.lembaga || '' }] : [];
});

// --- Siklus program & migrasi dari Kegiatan Rutin ---
export const SIKLUS = ['Tahunan', 'Bulanan', 'Mingguan', 'Harian'];

export function siklusDari(frekuensi) {
  const f = String(frekuensi || '');
  if (f === 'harian') return 'Harian';
  if (f === 'mingguan' || f === 'dua_pekan') return 'Mingguan';
  if (f === 'tahunan' || f === 'hijriah_tahunan') return 'Tahunan';
  return /bulanan/.test(f) ? 'Bulanan' : '';
}

const kunci = (judul, lembaga) => `${teks(judul).toLowerCase().replace(/\s+/g, ' ')}|${teks(lembaga)}`;

// Rencana perapian: rutin/kegiatan yang belum terhubung dikelompokkan menurut nama + lembaga.
// Program bernama sama dipakai ulang; kegiatan sekali jalan hanya ditautkan bila namanya cocok (tidak membuat program baru).
export function rencanaMigrasi(programs = [], rutin = [], events = []) {
  const ada = new Set(programs.map((p) => p.id));
  const bebas = (x) => !x.programId || !ada.has(x.programId);
  const grup = new Map();
  const buat = (k, awal) => { if (!grup.has(k)) grup.set(k, { key: k, programId: '', rutinIds: [], eventIds: [], siklus: '', isiSiklus: false, ...awal }); return grup.get(k); };
  programs.forEach((p) => {
    const k = kunci(p.judul, p.lembaga);
    if (!grup.has(k)) buat(k, { programId: p.id, judul: p.judul, lembaga: p.lembaga || '', siklus: p.siklus || '', punyaSiklus: !!p.siklus });
  });
  rutin.filter((r) => bebas(r) && teks(r.judul)).forEach((r) => {
    const g = buat(kunci(r.judul, r.lembaga), { judul: teks(r.judul), lembaga: r.lembaga || '' });
    g.rutinIds.push(r.id);
    if (!g.siklus) g.siklus = siklusDari(r.frekuensi);
  });
  events.filter(bebas).forEach((e) => grup.get(kunci(e.judul, e.lembaga))?.eventIds.push(e.id));
  // program lama tanpa siklus: ambil dari rutin yang sudah terhubung
  grup.forEach((g) => {
    if (!g.programId || g.punyaSiklus) return;
    if (!g.siklus) g.siklus = siklusDari(rutin.find((r) => r.programId === g.programId)?.frekuensi);
    g.isiSiklus = !!g.siklus;
  });
  return [...grup.values()].filter((g) => g.rutinIds.length || g.eventIds.length || g.isiSiklus)
    .sort((a, b) => teks(a.judul).localeCompare(teks(b.judul)));
}
