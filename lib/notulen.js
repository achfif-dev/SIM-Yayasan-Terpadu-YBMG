// Fungsi murni untuk Notulen Rapat: bentuk data, validasi, penggabungan susunan panitia, rencana penerapan ke
// kepanitiaan, dan teks WhatsApp. Tanpa Firebase/React supaya mudah diuji (lihat tests/notulen.test.js).
//
// Alur integrasi:
//   Notulen (privat, khusus admin)  ──[ keputusan jenis "panitia" + status Final + tombol Terapkan ]──▶  `panitia` (kepanitiaan)
// Hanya HASIL KEPUTUSAN (info kegiatan, susunan panitia, RAB) yang disalin ke kepanitiaan. Isi pembahasan, daftar hadir,
// dan tindak lanjut tetap di notulen, sebab kepanitiaan bisa dibagikan publik lewat tautan laporan.
import { JENIS_KEGIATAN, kelompokSeksi, newId, num, rupiah, strukturBaru, tglHariIni, tglPanjang } from './kegiatan';

export const JENIS_RAPAT = ['Rapat Pengurus', 'Rapat Pleno', 'Rapat Panitia', 'Rapat Koordinasi', 'Musyawarah', 'Lainnya'];
export const STATUS_NOTULEN = ['Draf', 'Final'];
export const JENIS_KEPUTUSAN = [['umum', 'Keputusan umum'], ['panitia', 'Pembentukan / perubahan kepanitiaan']];
export const MODE_PANITIA = [['baru', 'Bentuk kepanitiaan kegiatan baru'], ['ubah', 'Ubah susunan kepanitiaan yang sudah ada']];

// Batas jumlah agar dokumen tetap jauh di bawah 1 MiB (samakan dengan firestore.rules).
export const MAKS = { peserta: 100, agenda: 30, keputusan: 30, tindak: 50, struktur: 120, rab: 30, pembahasan: 30000, uraian: 5000 };

const rapi = (s) => String(s ?? '').trim();
const kecil = (s) => rapi(s).toLowerCase().replace(/\s+/g, ' ');

// ---------- Bentuk data ----------
export const pesertaBaru = (nama = '', jabatan = '') => ({ id: newId(), nama, jabatan, hadir: true });
export const agendaBaru = (teks = '') => ({ id: newId(), teks });
export const tindakBaru = () => ({ id: newId(), tugas: '', pj: '', tenggat: '', selesai: false });
export const barisStruktur = (seksi = '', jabatan = 'Anggota', nama = '') => ({ id: newId(), seksi, jabatan, nama });
export const barisRab = () => ({ id: newId(), kategori: '', jumlah: '' });

export const keputusanUmum = () => ({ id: newId(), jenis: 'umum', uraian: '' });

export function keputusanPanitia(mode = 'baru') {
  return {
    id: newId(), jenis: 'panitia', uraian: '', mode,
    targetId: '', targetNama: '',
    kegiatan: { nama: '', jenis: JENIS_KEGIATAN[0], tanggal: '', tanggalSelesai: '', lokasi: '' },
    struktur: mode === 'baru' ? strukturBaru() : [],
    rab: [],
    diterapkan: null, // { kegiatanId, kegiatanNama, pada (ISO), oleh, ringkas } — string biasa: serverTimestamp tidak boleh di dalam array
  };
}

export function notulenBaru() {
  return {
    judul: '', jenis: JENIS_RAPAT[0], nomor: '', tanggal: tglHariIni(), jamMulai: '', jamSelesai: '', tempat: '',
    pimpinan: '', notulis: '', status: 'Draf', kegiatanId: '', kegiatanNama: '',
    peserta: [], agenda: [], pembahasan: '', keputusan: [], tindakLanjut: [],
    berikutnya: { tanggal: '', jam: '', tempat: '' },
    kegiatanTerkait: [], // ID kegiatan yang terhubung (diisi otomatis saat disimpan/diterapkan; dipakai untuk tab "Rapat" di Kepanitiaan)
  };
}

// Lengkapi dokumen lama/sebagian dengan nilai bawaan (aman terhadap field yang belum ada)
export function lengkapiNotulen(d = {}) {
  const b = notulenBaru();
  return {
    ...b, ...d,
    peserta: Array.isArray(d.peserta) ? d.peserta : [],
    agenda: Array.isArray(d.agenda) ? d.agenda : [],
    keputusan: Array.isArray(d.keputusan) ? d.keputusan : [],
    tindakLanjut: Array.isArray(d.tindakLanjut) ? d.tindakLanjut : [],
    berikutnya: { ...b.berikutnya, ...(d.berikutnya || {}) },
    kegiatanTerkait: Array.isArray(d.kegiatanTerkait) ? d.kegiatanTerkait : [],
  };
}

// ---------- Validasi ----------
export function validasiNotulen(n) {
  if (!rapi(n.judul)) return 'Judul rapat wajib diisi';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(n.tanggal || ''))) return 'Tanggal rapat wajib diisi';
  if (!STATUS_NOTULEN.includes(n.status)) return 'Status tidak dikenal';
  if (n.peserta.length > MAKS.peserta) return `Peserta maksimal ${MAKS.peserta} orang`;
  if (n.agenda.length > MAKS.agenda) return `Agenda maksimal ${MAKS.agenda} butir`;
  if (n.keputusan.length > MAKS.keputusan) return `Keputusan maksimal ${MAKS.keputusan} butir`;
  if (n.tindakLanjut.length > MAKS.tindak) return `Tindak lanjut maksimal ${MAKS.tindak} butir`;
  if (rapi(n.pembahasan).length > MAKS.pembahasan) return `Pembahasan terlalu panjang (maks. ${MAKS.pembahasan} karakter)`;
  for (const k of n.keputusan) {
    if (rapi(k.uraian).length > MAKS.uraian) return `Uraian keputusan terlalu panjang (maks. ${MAKS.uraian} karakter)`;
    if (k.jenis === 'panitia') {
      if ((k.struktur || []).length > MAKS.struktur) return `Susunan panitia maksimal ${MAKS.struktur} baris`;
      if ((k.rab || []).length > MAKS.rab) return `RAB maksimal ${MAKS.rab} baris`;
    }
  }
  return '';
}

// Bisakah keputusan panitia ini diterapkan? Mengembalikan pesan galat, atau '' bila bisa.
export function validasiPenerapan(n, k) {
  if (!k || k.jenis !== 'panitia') return 'Bukan keputusan kepanitiaan';
  if (n.status !== 'Final') return 'Finalkan notulen dulu (ubah status ke Final lalu simpan) sebelum diterapkan.';
  if (k.mode === 'ubah') {
    if (!k.targetId) return 'Pilih kegiatan yang susunan panitianya diubah.';
  } else if (!rapi(k.kegiatan?.nama)) return 'Nama kegiatan wajib diisi.';
  const adaNama = (k.struktur || []).some((r) => rapi(r.nama));
  const adaRab = (k.rab || []).some((r) => rapi(r.kategori) && num(r.jumlah) > 0);
  if (k.mode === 'ubah' && !adaNama && !adaRab) return 'Tidak ada nama panitia atau RAB yang akan diterapkan.';
  return '';
}

// ---------- Penggabungan susunan panitia ----------
const kunciBaris = (r) => `${kecil(r.seksi)}|${kecil(r.jabatan)}`;
const jabatanJamak = (j) => /^(anggota|staf|staff|pembantu)$/i.test(rapi(j));

// Gabungkan susunan dari notulen (`baru`) ke susunan kegiatan yang sudah ada (`lama`) TANPA menghapus apa pun:
//  - baris notulen yang namanya kosong diabaikan (tidak mengosongkan nama yang sudah ada),
//  - nama yang sama pada seksi+jabatan yang sama tidak diduplikasi,
//  - baris kosong di seksi+jabatan yang sama diisi lebih dulu,
//  - jabatan tunggal (Ketua, Bendahara, dst.) yang sudah berisi nama lain DIGANTI (dilaporkan di `diganti`),
//  - jabatan jamak (Anggota, dst.) atau baris yang belum ada ditambahkan sebagai baris baru.
export function gabungStruktur(lama = [], baru = []) {
  const hasil = (lama || []).map((r) => ({ ...r }));
  const ringkas = { diisi: [], diganti: [], ditambah: [], sama: 0 };
  const dipakai = new Set(); // baris (menurut objeknya, bukan id: data lama/impor bisa punya id kembar) yang sudah diisi pada pemanggilan ini
  (baru || []).forEach((b) => {
    const nama = rapi(b.nama);
    if (!nama) return;
    const seksi = rapi(b.seksi) || 'Lainnya';
    const jabatan = rapi(b.jabatan);
    const kunci = kunciBaris({ seksi, jabatan });
    const sejenis = hasil.filter((r) => kunciBaris(r) === kunci);
    if (sejenis.some((r) => kecil(r.nama) === kecil(nama))) { ringkas.sama += 1; return; }
    const kosong = sejenis.find((r) => !rapi(r.nama) && !dipakai.has(r));
    if (kosong) { kosong.nama = nama; dipakai.add(kosong); ringkas.diisi.push({ seksi, jabatan, nama }); return; }
    if (sejenis.length && !jabatanJamak(jabatan)) {
      const target = sejenis[0];
      ringkas.diganti.push({ seksi, jabatan, dari: rapi(target.nama), ke: nama });
      target.nama = nama;
      dipakai.add(target);
      return;
    }
    const baris = { id: newId(), seksi, jabatan, nama };
    hasil.push(baris);
    dipakai.add(baris);
    ringkas.ditambah.push({ seksi, jabatan, nama });
  });
  return { struktur: hasil, ringkas };
}

// RAB: kategori yang sama (tanpa peduli huruf besar/kecil) ditimpa nilainya dari notulen; kategori lain dipertahankan.
export function gabungRab(lama = [], baru = []) {
  const hasil = (lama || []).map((r) => ({ id: r.id || newId(), kategori: rapi(r.kategori), jumlah: Math.round(num(r.jumlah)) })).filter((r) => r.kategori);
  const ringkas = { diubah: [], ditambah: [] };
  (baru || []).forEach((b) => {
    const kategori = rapi(b.kategori);
    const jumlah = Math.round(num(b.jumlah));
    if (!kategori || !(jumlah > 0)) return;
    const ada = hasil.find((r) => kecil(r.kategori) === kecil(kategori));
    if (ada) { if (ada.jumlah !== jumlah) ringkas.diubah.push({ kategori, dari: ada.jumlah, ke: jumlah }); ada.jumlah = jumlah; } else {
      hasil.push({ id: newId(), kategori, jumlah });
      ringkas.ditambah.push({ kategori, jumlah });
    }
  });
  return { rab: hasil, ringkas };
}

// ---------- Penerapan keputusan → kepanitiaan ----------
// ID tetap supaya menerapkan ulang tidak membuat kegiatan ganda (idempoten).
export const idKegiatanNotulen = (notulenId, keputusanId) => `n_${notulenId}_${keputusanId}`;

export const ringkasTeks = (r) => {
  const out = [];
  if (r.baru) out.push('Kegiatan baru dibuat');
  if (r.struktur.diisi.length) out.push(`${r.struktur.diisi.length} jabatan diisi`);
  if (r.struktur.ditambah.length) out.push(`${r.struktur.ditambah.length} baris ditambah`);
  if (r.struktur.diganti.length) out.push(`${r.struktur.diganti.length} jabatan diganti`);
  if (r.struktur.sama) out.push(`${r.struktur.sama} sudah sama`);
  if (r.rab.diubah.length || r.rab.ditambah.length) out.push(`RAB: ${r.rab.ditambah.length} ditambah, ${r.rab.diubah.length} diubah`);
  return out.join(' · ') || 'Tidak ada perubahan';
};

// Hitung apa yang akan terjadi (dipakai untuk pratinjau SEBELUM diterapkan, dan oleh penerapan sebenarnya).
// kegiatanAda = dokumen `panitia` yang sudah ada (atau null bila belum ada / akan dibuat).
// Mengembalikan { baru, data (isi dokumen panitia yang ditulis), ringkas }.
export function rencanaPenerapan({ notulen, keputusan: k, kegiatanAda = null, notulenId = '' }) {
  const asal = { notulenAsalId: notulenId || notulen.id || '', rapatAsal: [rapi(notulen.judul), tglPanjang(notulen.tanggal)].filter(Boolean).join(' · ') };
  const struktur0 = kegiatanAda ? kegiatanAda.struktur || [] : [];
  const rab0 = kegiatanAda ? kegiatanAda.rab || [] : [];
  if (!kegiatanAda) {
    // Kegiatan baru: mulai dari kerangka bawaan, lalu isi dengan susunan dari notulen
    const g = gabungStruktur(strukturBaru(), k.struktur || []);
    const r = gabungRab([], k.rab || []);
    const kg = k.kegiatan || {};
    return {
      baru: true,
      data: {
        nama: rapi(kg.nama), jenis: kg.jenis || 'Lainnya', tanggal: kg.tanggal || '', tanggalSelesai: kg.tanggalSelesai || '', lokasi: rapi(kg.lokasi),
        status: 'Persiapan', publik: false, struktur: g.struktur, rab: r.rab, penutup: '', sisaDisposisi: '', mengetahuiNama: '', mengetahuiJabatan: 'Ketua Yayasan',
        ...asal,
      },
      ringkas: { baru: true, struktur: g.ringkas, rab: r.ringkas },
    };
  }
  const g = gabungStruktur(struktur0, k.struktur || []);
  const r = gabungRab(rab0, k.rab || []);
  // Kegiatan yang sudah ada: hanya susunan & RAB yang disentuh (nama/tanggal/lokasi/publik/kas tetap milik kegiatan itu).
  return { baru: false, data: { struktur: g.struktur, rab: r.rab }, ringkas: { baru: false, struktur: g.ringkas, rab: r.ringkas } };
}

// Himpun ID kegiatan yang terhubung ke notulen (kegiatan induk rapat + hasil penerapan), unik dan tanpa yang kosong.
export const kegiatanTerkaitDari = (n) => [...new Set([
  rapi(n.kegiatanId),
  ...(n.keputusan || []).map((k) => rapi(k.diterapkan?.kegiatanId)),
  ...(n.keputusan || []).filter((k) => k.jenis === 'panitia' && k.mode === 'ubah').map((k) => rapi(k.targetId)),
].filter(Boolean))];

// ---------- Ringkasan & teks ----------
export const hadirDari = (n) => (n.peserta || []).filter((p) => p.hadir !== false && rapi(p.nama));

export function ringkasNotulen(n) {
  const kep = (n.keputusan || []).length;
  const pan = (n.keputusan || []).filter((k) => k.jenis === 'panitia');
  const sudah = pan.filter((k) => k.diterapkan?.kegiatanId).length;
  const tindak = (n.tindakLanjut || []);
  return { keputusan: kep, panitia: pan.length, panitiaDiterapkan: sudah, tindak: tindak.length, tindakSelesai: tindak.filter((t) => t.selesai).length, hadir: hadirDari(n).length };
}

export const waktuRapat = (n) => {
  const j = (s) => rapi(s).replace(':', '.');
  const a = j(n.jamMulai);
  const b = j(n.jamSelesai);
  if (a && b) return `${a} – ${b} WIB`;
  if (a) return `${a} WIB s.d. selesai`;
  return '';
};

// Uraian keputusan kepanitiaan satu baris untuk teks/PDF
export function judulKeputusanPanitia(k) {
  if (k.mode === 'ubah') return `Perubahan susunan panitia ${k.targetNama || 'kegiatan terkait'}`;
  return `Pembentukan panitia ${rapi(k.kegiatan?.nama) || 'kegiatan'}`;
}

export function teksNotulen({ n, yayasan = '', statusHukum = '' }) {
  const out = [`*NOTULEN RAPAT*`, `*${String(n.judul || '').toUpperCase()}*`, yayasan];
  if (statusHukum) out.push(statusHukum);
  const info = [n.jenis, tglPanjang(n.tanggal), waktuRapat(n), n.tempat].filter(Boolean).join(' · ');
  if (info) out.push(info);
  const hadir = hadirDari(n);
  if (hadir.length) out.push('', `*Hadir (${hadir.length})*`, hadir.map((p) => (p.jabatan ? `${p.nama} (${p.jabatan})` : p.nama)).join(', '));
  const agenda = (n.agenda || []).filter((a) => rapi(a.teks));
  if (agenda.length) { out.push('', '*Agenda*'); agenda.forEach((a, i) => out.push(`${i + 1}. ${rapi(a.teks)}`)); }
  if (rapi(n.pembahasan)) out.push('', '*Pembahasan*', rapi(n.pembahasan));
  const kep = (n.keputusan || []).filter((k) => rapi(k.uraian) || k.jenis === 'panitia');
  if (kep.length) {
    out.push('', '*Keputusan*');
    kep.forEach((k, i) => {
      out.push(`${i + 1}. ${rapi(k.uraian) || (k.jenis === 'panitia' ? judulKeputusanPanitia(k) : '')}`);
      if (k.jenis === 'panitia') {
        const g = kelompokSeksi(k.struktur, true);
        g.forEach((s) => out.push(`   _${s.seksi}_: ${s.anggota.map((r) => `${r.jabatan} ${r.nama}`).join('; ')}`));
        const rab = (k.rab || []).filter((r) => rapi(r.kategori) && num(r.jumlah) > 0);
        if (rab.length) out.push(`   RAB: ${rupiah(rab.reduce((s, r) => s + num(r.jumlah), 0))}`);
      }
    });
  }
  const tindak = (n.tindakLanjut || []).filter((t) => rapi(t.tugas));
  if (tindak.length) {
    out.push('', '*Tindak lanjut*');
    tindak.forEach((t) => out.push(`• ${rapi(t.tugas)}${t.pj ? ` — ${rapi(t.pj)}` : ''}${t.tenggat ? ` (s.d. ${tglPanjang(t.tenggat)})` : ''}${t.selesai ? ' ✓' : ''}`));
  }
  const b = n.berikutnya || {};
  if (b.tanggal) out.push('', `*Rapat berikutnya:* ${[tglPanjang(b.tanggal), rapi(b.jam) && `${rapi(b.jam)} WIB`, rapi(b.tempat)].filter(Boolean).join(' · ')}`);
  return out.join('\n');
}

