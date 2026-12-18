// Fungsi murni untuk undangan (surat resmi / kartu) — tanpa Firebase/React supaya mudah diuji.
// Undangan bisa terkait kegiatan berkepanitiaan (data terisi otomatis dari kegiatan) atau umum; semua isian tetap bisa diubah.
import { namaJabatan, newId, rentangTanggal, tglHariIni, tglPanjang } from './kegiatan';

const HARI = ['Ahad', 'Senin', 'Selasa', 'Rabu', 'Kamis', "Jum'at", 'Sabtu'];
export const FORMAT = [['surat', 'Surat resmi'], ['kartu', 'Kartu undangan (mendatar, enak dibagikan ke WhatsApp)']];
export const KOP = [['yayasan', 'Yayasan'], ['lembaga', 'Atas nama Lembaga'], ['unit', 'Atas nama Unit (sub unit)'], ['panitia', 'Panitia kegiatan']];
// 'lembaga' dan 'unit' sama-sama dicari di daftar `institutions`
export const kopLembaga = (u = {}) => u.kopJenis === 'lembaga' || u.kopJenis === 'unit';
export const UKURAN_HURUF = [['kecil', 'Kecil'], ['sedang', 'Sedang'], ['besar', 'Besar']];
export const MAKS_PENERIMA = 200;
export const MAKS_PENANDA = 3;

// '2026-11-20' → 'Jum'at'; kosong bila tanggal tidak valid
export function namaHari(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
  if (!m) return '';
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return Number.isNaN(d.getTime()) ? '' : HARI[d.getUTCDay()];
}

// 'Jum'at, 20 November 2026' atau 'Jum'at, 20 November 2026 s.d. Sabtu, 21 November 2026'
export function hariTanggal(a, b) {
  if (!a) return '';
  const satu = (t) => [namaHari(t), tglPanjang(t)].filter(Boolean).join(', ');
  return !b || b === a ? satu(a) : `${satu(a)} s.d. ${satu(b)}`;
}

// '08.00 WIB s.d. selesai' / '19.30 – 21.30 WIB'
export function waktuTeks(mulai, selesai, zona = 'WIB') {
  const j = (s) => String(s || '').trim().replace(':', '.');
  const a = j(mulai);
  const b = j(selesai);
  if (!a && !b) return '';
  if (a && b) return `${a} – ${b} ${zona}`.trim();
  if (a) return `${a} ${zona} s.d. selesai`.trim();
  return `s.d. ${b} ${zona}`.trim();
}

export const TEMPLATE = [
  {
    id: 'hari-besar', nama: 'Peringatan hari besar / pengajian',
    perihal: 'Undangan {kegiatan}',
    pembuka: 'Dengan segala hormat, dalam rangka {kegiatan}, kami mengundang Bapak/Ibu/Saudara/i untuk berkenan hadir pada acara yang insya Allah akan dilaksanakan pada:',
    penutup: 'Demikian undangan ini kami sampaikan. Atas kehadiran dan partisipasi Bapak/Ibu/Saudara/i, kami ucapkan jazakumullahu khairan katsiran.',
  },
  {
    id: 'rapat', nama: 'Rapat / musyawarah',
    perihal: 'Undangan {kegiatan}',
    pembuka: 'Sehubungan dengan {kegiatan}, kami mengharap kehadiran Bapak/Ibu/Saudara/i pada rapat yang akan dilaksanakan pada:',
    penutup: 'Mengingat pentingnya acara tersebut, kami mohon kehadiran tepat waktu. Atas perhatian dan kehadirannya kami ucapkan terima kasih.',
  },
  {
    id: 'umum', nama: 'Umum',
    perihal: 'Undangan',
    pembuka: 'Dengan hormat, bersama surat ini kami mengundang Bapak/Ibu/Saudara/i untuk menghadiri {kegiatan} yang akan dilaksanakan pada:',
    penutup: 'Demikian undangan ini kami sampaikan. Atas perhatian dan kehadirannya kami ucapkan terima kasih.',
  },
];

const isi = (s, kegiatan) => String(s).replaceAll('{kegiatan}', kegiatan || 'acara kami');

// Terapkan kerangka kalimat; {kegiatan} diganti nama acara. Tidak menyentuh isian lain.
export function terapkanTemplate(id, u) {
  const t = TEMPLATE.find((x) => x.id === id) || TEMPLATE[0];
  const nama = String(u.acara || u.kegiatanNama || '').trim();
  return { perihal: isi(t.perihal, nama).trim(), pembuka: isi(t.pembuka, nama), penutup: isi(t.penutup, nama), templateId: t.id };
}

export const penandaBaru = (jabatan = '', nama = '') => ({ id: newId(), jabatan, nama, asetId: '' });

export function undanganBaru() {
  const tpl = TEMPLATE[0];
  return {
    judul: '', // nama internal di daftar
    tipe: 'umum', kegiatanId: '', kegiatanNama: '',
    format: 'surat', ukuranKertas: 'a4', kopJenis: 'yayasan', atasNama: '', tampilLogo: true, ukuranMode: 'otomatis', marginMode: 'anri', ukuranHuruf: 'sedang', fontSurat: 'times', fontArab: 'amiri',
    nomor: '', lampiran: '', perihal: 'Undangan',
    kepada: 'Bapak/Ibu/Saudara/i', tempatTujuan: 'di Tempat', penerimaMode: 'satu', penerimaDaftar: '',
    salamPembuka: "Assalamu'alaikum Warahmatullahi Wabarakatuh",
    pembuka: tpl.pembuka.replace('{kegiatan}', 'acara kami'), templateId: tpl.id,
    acara: '', tanggal: '', tanggalSelesai: '', jamMulai: '', jamSelesai: '', zona: 'WIB', tempat: '',
    rincian: [], // [{id, label, nilai}] baris tambahan, mis. Pakaian / Dresscode
    penutup: tpl.penutup, salamPenutup: "Wassalamu'alaikum Warahmatullahi Wabarakatuh",
    tempatSurat: '', tanggalSurat: tglHariIni(),
    ttd: [penandaBaru('Ketua'), penandaBaru('Sekretaris')],
    mengetahuiAktif: false, mengetahui: { jabatan: 'Ketua Yayasan', nama: '', asetId: '' },
    stempelId: '', stempelDi: '0', // '0','1','2' = penandatangan ke-N, 'm' = mengetahui, '' = tanpa stempel
    tembusan: '',
  };
}

// Isi otomatis dari kegiatan berkepanitiaan (k = dokumen `panitia`). Hasilnya hanya "saran awal": semuanya bisa diubah admin.
export function isiDariKegiatan(k) {
  const ketua = namaJabatan(k.struktur, /^ketua(\s+panitia)?$/i);
  const sekretaris = namaJabatan(k.struktur, /sekretaris/i);
  const tpl = TEMPLATE[0];
  const nama = k.nama || '';
  return {
    tipe: 'kegiatan', kegiatanId: k.id || '', kegiatanNama: nama, kopJenis: 'panitia',
    acara: nama, tanggal: k.tanggal || '', tanggalSelesai: k.tanggalSelesai || '', tempat: k.lokasi || '',
    judul: `Undangan ${nama}`.trim(), perihal: isi(tpl.perihal, nama), pembuka: isi(tpl.pembuka, nama), penutup: tpl.penutup, templateId: tpl.id,
    ttd: [penandaBaru('Ketua Panitia', ketua), penandaBaru('Sekretaris', sekretaris)],
  };
}

// Lembaga/unit yang dipilih untuk kop. Dicocokkan lewat ID dulu (tahan terhadap penggantian nama), lalu lewat nama.
export const cariLembaga = (u = {}, lembaga = []) => (lembaga || []).find((x) => u.atasId && x.id === u.atasId)
  || (lembaga || []).find((x) => u.atasNama && (x.namaLembaga || '') === u.atasNama) || null;

// true bila kop lembaga diminta tetapi lembaganya sudah tidak ditemukan (dihapus / diganti nama pada surat lama).
// Dulu keadaan ini diam-diam mencetak kop YAYASAN; sekarang pemanggil (pembuat PDF) harus menolak.
export const kopHilang = (u = {}, lembaga = []) => kopLembaga(u) && !cariLembaga(u, lembaga);

// Kontak kop: bila lembaga mengisi salah satu kontaknya sendiri, pakai kontak lembaga saja (tidak dicampur dengan kontak yayasan).
const kontakKop = (l, profil) => ((l.alamat || l.telepon || l.email)
  ? { alamat: l.alamat || '', telepon: l.telepon || '', email: l.email || '' }
  : { alamat: profil.alamat, telepon: profil.telepon, email: profil.email });

// Data kop (diteruskan ke Kertas.kop): menurut jenis kop — yayasan, lembaga/unit di bawahnya, atau panitia kegiatan.
export function dataKop(profil = {}, u = {}, lembaga = []) {
  const yay = profil.namaYayasan || 'Yayasan';
  const naungan = profil.statusHukum ? `\n${profil.statusHukum}` : '';
  if (kopLembaga(u)) {
    const l = cariLembaga(u, lembaga);
    if (l) {
      const induk = l.indukId ? (lembaga || []).find((x) => x.id === l.indukId) : null;
      const bawah = induk ? `Unit di bawah ${induk.namaLembaga}, naungan ${yay}` : `Di bawah naungan ${yay}`;
      return { ...profil, ...kontakKop(l, profil), namaYayasan: l.namaLembaga, statusHukum: `${bawah}${naungan}`, logoUrl: l.logoUrl || profil.logoUrl };
    }
  }
  // Kop panitia format SURAT (contoh: surat permohonan partisipasi dana): judul panitia tebal, lalu nama acara dan lokasi,
  // lalu kotak alamat sekretariat. Aktif bila isian `panitiaAcara` ada (dibawa surat baru); undangan lama memakai format di bawahnya.
  if (u.kopJenis === 'panitia' && u.panitiaAcara !== undefined) {
    const l = cariLembaga(u, lembaga); // opsional: lembaga/masjid induk → logo & kontak sekretariat bawaan
    const acara = String(u.panitiaAcara || '').trim().toUpperCase();
    const lokasi = String(u.panitiaLokasi || '').trim();
    const kontak = l ? kontakKop(l, profil) : { alamat: profil.alamat, telepon: profil.telepon, email: profil.email };
    const kontakTeks = [kontak.alamat, [kontak.telepon && `Tlp. ${kontak.telepon}`, kontak.email].filter(Boolean).join(' · ')].filter(Boolean).join('. ');
    const sekretariat = String(u.panitiaSekretariat || '').trim() || (kontakTeks && `Sekretariat ${l ? l.namaLembaga : yay}. ${kontakTeks}`);
    return {
      ...profil, ...kontak, logoUrl: (l && l.logoUrl) || profil.logoUrl,
      namaYayasan: String(u.panitiaJudul || '').trim().toUpperCase() || 'PANITIA PENYELENGGARAAN',
      statusHukum: '', alamat: '', telepon: '', email: '',
      kopBaris: [acara, lokasi].filter(Boolean), sekretariat,
      pengirim: acara ? `Panitia ${String(u.panitiaAcara).trim()}` : '',
    };
  }
  if (u.kopJenis === 'panitia' && (u.kegiatanNama || u.acara)) {
    return { ...profil, namaYayasan: `PANITIA ${String(u.kegiatanNama || u.acara).toUpperCase()}`, statusHukum: `${yay}${naungan}` };
  }
  return profil;
}

// Baris rincian [label, nilai] yang tampil di surat/kartu; baris kosong dibuang.
export function rincianBaris(u) {
  const baris = [
    ['Hari / Tanggal', hariTanggal(u.tanggal, u.tanggalSelesai)],
    ['Waktu', waktuTeks(u.jamMulai, u.jamSelesai, u.zona || 'WIB')],
    ['Tempat', String(u.tempat || '').trim()],
    ['Acara', String(u.acara || '').trim()],
    ...(u.rincian || []).map((r) => [String(r.label || '').trim(), String(r.nilai || '').trim()]),
  ];
  return baris.filter(([l, v]) => l && v);
}

// Daftar penerima dari teks (satu nama per baris), tanpa duplikat, maksimal MAKS_PENERIMA
export function daftarPenerima(teks) {
  const lihat = new Set();
  const out = [];
  String(teks || '').split(/\r?\n/).forEach((s) => {
    const n = s.replace(/^\s*(\d+[.)]|[-•*])\s*/, '').trim();
    const kunci = n.toLowerCase();
    if (n && !lihat.has(kunci)) { lihat.add(kunci); out.push(n); }
  });
  return out.slice(0, MAKS_PENERIMA);
}

export const penerimaFinal = (u) => {
  const d = u.penerimaMode === 'daftar' ? daftarPenerima(u.penerimaDaftar) : [];
  return d.length ? d : [String(u.kepada || '').trim() || 'Bapak/Ibu/Saudara/i'];
};

export function validasiUndangan(u) {
  if (!String(u.judul || '').trim() && !String(u.acara || '').trim()) return 'Isi nama acara atau judul undangan.';
  if (!u.tanggal) return 'Tanggal acara wajib diisi.';
  if (u.tanggalSelesai && u.tanggalSelesai < u.tanggal) return 'Tanggal selesai tidak boleh lebih awal dari tanggal mulai.';
  if (u.jamMulai && u.jamSelesai && u.jamSelesai <= u.jamMulai) return 'Jam selesai harus setelah jam mulai (kosongkan jam selesai bila "sampai selesai").';
  if (kopLembaga(u) && !u.atasNama) return `Pilih ${u.kopJenis === 'unit' ? 'unit' : 'lembaga'} untuk kop, atau ganti jenis kop.`;
  if ((u.ttd || []).length > MAKS_PENANDA) return `Penandatangan maksimal ${MAKS_PENANDA} orang.`;
  return '';
}

// Teks WhatsApp (format tebal *…*) untuk satu penerima.
export function teksUndangan({ u, kop = {}, nama = '' }) {
  const out = ['*UNDANGAN*'];
  const judul = String(u.acara || u.kegiatanNama || u.judul || '').trim();
  if (judul) out.push(`*${judul.toUpperCase()}*`);
  if (kop.namaYayasan) out.push(kop.namaYayasan);
  out.push('', `Kepada Yth. ${nama || u.kepada || 'Bapak/Ibu/Saudara/i'}`);
  if (u.salamPembuka) out.push('', u.salamPembuka);
  if (u.pembuka) out.push('', u.pembuka);
  const ikon = { 'Hari / Tanggal': '📅', Waktu: '🕗', Tempat: '📍' };
  out.push('');
  rincianBaris(u).filter(([l]) => l !== 'Acara').forEach(([l, v]) => out.push(`${ikon[l] || '•'} *${l}:* ${v}`));
  if (u.penutup) out.push('', u.penutup);
  if (u.salamPenutup) out.push('', u.salamPenutup);
  const ttd = (u.ttd || []).filter((s) => String(s.nama || '').trim());
  if (ttd.length) {
    out.push('');
    ttd.forEach((s) => out.push(`${s.jabatan ? `${s.jabatan}: ` : ''}${s.nama}`));
  }
  return out.join('\n');
}

export const ringkasUndangan = (u) => [rentangTanggal(u.tanggal, u.tanggalSelesai), u.tempat].filter(Boolean).join(' · ');
