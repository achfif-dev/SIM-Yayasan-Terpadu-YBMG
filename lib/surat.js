// Fungsi murni untuk SURAT (resmi maupun tidak resmi) — tanpa Firebase/React supaya mudah diuji.
// Model dokumen (koleksi `surat`):
//   ragam      : 'resmi' | 'tidak_resmi'
//   bentuk     : 'surat' (Nomor/Lampiran/Perihal + Kepada Yth.) | 'judul' (judul di tengah, mis. SURAT TUGAS + nomor)
//   kopJenis   : 'yayasan' | 'lembaga' | 'unit' | 'panitia' | 'tanpa'   (atasId/atasNama = lembaga atau sub unit yang dipilih)
//   panitia*   : khusus kopJenis 'panitia' — panitiaJudul ('PANITIA PENYELENGGARAAN'), panitiaAcara, panitiaLokasi, panitiaSekretariat, kegiatanId (dokumen `panitia`, opsional).
//                Bila atasId diisi, logo & kontak sekretariat diambil dari lembaga/masjid itu.
//   nomorMode  : 'manual' | 'otomatis' | 'tanpa'            (otomatis: nomor diterbitkan atomik lewat lib/suratDb.js)
//   isi        : [{id, tipe:'paragraf', teks} | {id, tipe:'daftar', gaya, teks} | {id, tipe:'rincian', baris:[{id,label,nilai}]}]
//   status     : 'Draf' | 'Final'
//   fontSurat  : 'bawaan' | 'times' | 'calibri' | 'cambria' | 'verdana' | 'courier'   (lihat ./fontSurat; dokumen lama tanpa isian = bawaan/Arial, dokumen baru = 'times')
//   ukuranMode : 'otomatis' | 'manual' | 'lama'   (lihat ./ukuranSurat; dokumen lama tanpa isian dibaca 'lama' = Kecil/Sedang/Besar seperti dulu; dokumen baru = 'otomatis' 12 pt)
//   marginMode : 'anri' | 'manual' | 'lama'   (lihat ./ukuranSurat; tanpa isian = 'lama'); marginKiri/Kanan/Atas/Bawah (mm) dipakai bila 'manual'
//   ukuranIsi/ukuranJudul/ukuranKop/ukuranTtd/ukuranTembusan : pt, dipakai hanya bila ukuranMode = 'manual'
//   ukuranKertas : 'a4' | 'f4' | 'letter' | 'legal'   (lihat ./kertas; tanpa isian = 'a4' = kertas yang selalu dipakai sebelum ada pilihan)
//   fontArab   : 'amiri' | 'scheherazade' | 'naskh' | 'lateef' | 'kufi'   (lihat ./fontArab; kosong = amiri)
// Kop (yayasan/lembaga/panitia) memakai dataKop() dari ./undangan agar tampilannya sama dengan undangan.
import { namaJabatan, newId, tglHariIni, tglPanjang } from './kegiatan';
import { dataKop, kopHilang } from './undangan';

export const RAGAM = [['resmi', 'Surat resmi (berkop, bernomor)'], ['tidak_resmi', 'Surat biasa / tidak resmi']];
export const BENTUK = [['surat', 'Surat dinas (Nomor, Lampiran, Perihal, Kepada Yth.)'], ['judul', 'Bertajuk (mis. SURAT TUGAS / SURAT KETERANGAN)']];
export const KOP_SURAT = [['yayasan', 'Atas nama Yayasan'], ['lembaga', 'Atas nama Lembaga'], ['unit', 'Atas nama Unit (sub unit)'], ['panitia', 'Atas nama Panitia kegiatan'], ['tanpa', 'Tanpa kop']];
export const MODE_NOMOR = [['manual', 'Ketik sendiri'], ['otomatis', 'Otomatis (berurutan per kode & tahun)'], ['tanpa', 'Tanpa nomor']];
export const STATUS_SURAT = ['Draf', 'Final'];
export const GAYA_DAFTAR = [['angka', '1. 2. 3.'], ['huruf', 'a. b. c.'], ['titik', '• butir']];
export const UKURAN_HURUF = [['kecil', 'Kecil'], ['sedang', 'Sedang'], ['besar', 'Besar']];
export const MAKS_PENANDA = 3;
export const MAKS_BLOK = 60;
export const MAKS_KARAKTER = 200000; // batas aman isi surat (dokumen Firestore maks. ±1 MiB)
export const POLA_NOMOR = '{no}/{kode}/{bulan}/{tahun}';

// ---------- Blok isi ----------
export const paragrafBaru = (teks = '') => ({ id: newId(), tipe: 'paragraf', teks });
export const daftarBaru = (gaya = 'angka', teks = '') => ({ id: newId(), tipe: 'daftar', gaya, teks });
export const rincianBaru = (pasangan = [['', '']]) => ({ id: newId(), tipe: 'rincian', baris: pasangan.map(([label, nilai]) => ({ id: newId(), label, nilai })) });
export const penandaBaru = (jabatan = '', nama = '') => ({ id: newId(), jabatan, nama, asetId: '' });

export function blokBaru(tipe) {
  if (tipe === 'daftar') return daftarBaru();
  if (tipe === 'rincian') return rincianBaru();
  return paragrafBaru();
}

// Salin blok dengan ID baru (template tidak boleh berbagi ID antar surat)
export function klonBlok(b) {
  if (b.tipe === 'rincian') return { ...b, id: newId(), baris: (b.baris || []).map((r) => ({ ...r, id: newId() })) };
  return { ...b, id: newId() };
}

// Butir daftar dari teks (satu butir per baris). Awalan nomor/butir yang diketik sendiri dibuang agar tidak ganda.
export function butirDaftar(teks) {
  return String(teks || '').split(/\r?\n/).map((s) => s.replace(/^\s*(\d+[.)]|[a-zA-Z][.)]|[-•*])\s+/, '').trim()).filter(Boolean);
}

export function penanda(gaya, i) {
  if (gaya === 'huruf') return `${String.fromCharCode(97 + (i % 26))}.`;
  if (gaya === 'titik') return '•';
  return `${i + 1}.`;
}

// Baris rincian [label, nilai] yang terisi (label wajib; nilai kosong ikut tampil sebagai garis titik di PDF bila label ada)
export const barisRincian = (b) => (b.baris || []).map((r) => [String(r.label || '').trim(), String(r.nilai || '').trim()]).filter(([l]) => l);

// Blok yang punya isi (blok kosong dibuang saat dicetak)
export function blokTerisi(isi = []) {
  return (isi || []).filter((b) => {
    if (b.tipe === 'daftar') return butirDaftar(b.teks).length > 0;
    if (b.tipe === 'rincian') return barisRincian(b).length > 0;
    return String(b.teks || '').trim().length > 0;
  });
}

// ---------- Kerangka (template) ----------
const SALAM_AWAL = "Assalamu'alaikum Warahmatullahi Wabarakatuh";
const SALAM_AKHIR = "Wassalamu'alaikum Warahmatullahi Wabarakatuh";
const TERIMA_KASIH = 'Demikian surat ini kami sampaikan. Atas perhatian dan kerja sama Bapak/Ibu/Saudara/i, kami ucapkan terima kasih.';

export const TEMPLATE_SURAT = [
  {
    id: 'resmi-umum', nama: 'Surat resmi umum', ragam: 'resmi', bentuk: 'surat', kode: 'SR', perihal: '',
    salamPembuka: SALAM_AWAL, pembuka: 'Dengan hormat,', penutup: TERIMA_KASIH, salamPenutup: SALAM_AKHIR,
    isi: () => [paragrafBaru('Sehubungan dengan … (tuliskan latar belakang surat), bersama ini kami sampaikan bahwa … (tuliskan maksud surat).')],
  },
  {
    id: 'permohonan', nama: 'Surat permohonan', ragam: 'resmi', bentuk: 'surat', kode: 'SP', perihal: 'Permohonan …',
    salamPembuka: SALAM_AWAL, pembuka: 'Dengan hormat, melalui surat ini kami bermaksud mengajukan permohonan … (tuliskan hal yang dimohon).', penutup: 'Demikian permohonan ini kami sampaikan. Atas perkenan dan bantuan Bapak/Ibu/Saudara/i, kami ucapkan jazakumullahu khairan katsiran.', salamPenutup: SALAM_AKHIR,
    isi: () => [paragrafBaru('Adapun rincian permohonan kami adalah sebagai berikut:'), rincianBaru([['Kegiatan', ''], ['Hari / Tanggal', ''], ['Tempat', '']])],
  },
  {
    id: 'pemberitahuan', nama: 'Surat pemberitahuan / edaran', ragam: 'resmi', bentuk: 'surat', kode: 'SE', perihal: 'Pemberitahuan …',
    salamPembuka: SALAM_AWAL, pembuka: 'Dengan hormat, sehubungan dengan … (tuliskan dasar pemberitahuan), dengan ini kami beritahukan bahwa:', penutup: 'Demikian pemberitahuan ini kami sampaikan untuk dapat dilaksanakan sebagaimana mestinya. Atas perhatiannya kami ucapkan terima kasih.', salamPenutup: SALAM_AKHIR,
    isi: () => [daftarBaru('angka', '… (butir pertama)\n… (butir kedua)')],
  },
  {
    id: 'tugas', nama: 'Surat tugas', ragam: 'resmi', bentuk: 'judul', kode: 'ST', judulSurat: 'SURAT TUGAS', perihal: '',
    salamPembuka: '', pembuka: 'Yang bertanda tangan di bawah ini, {pengirim}, dengan ini memberikan tugas kepada:', penutup: 'Demikian surat tugas ini dibuat untuk dilaksanakan dengan penuh tanggung jawab.', salamPenutup: '',
    isi: () => [rincianBaru([['Nama', ''], ['Jabatan', ''], ['Tugas', '']]), paragrafBaru('Untuk melaksanakan tugas tersebut pada:'), rincianBaru([['Hari / Tanggal', ''], ['Tempat', '']])],
  },
  {
    id: 'keterangan', nama: 'Surat keterangan', ragam: 'resmi', bentuk: 'judul', kode: 'SK', judulSurat: 'SURAT KETERANGAN', perihal: '',
    salamPembuka: '', pembuka: 'Yang bertanda tangan di bawah ini, pengurus {pengirim}, menerangkan dengan sebenarnya bahwa:', penutup: 'Demikian surat keterangan ini dibuat dengan sebenarnya untuk dipergunakan sebagaimana mestinya.', salamPenutup: '',
    isi: () => [rincianBaru([['Nama', ''], ['Tempat, tanggal lahir', ''], ['Alamat', '']]), paragrafBaru('Adalah benar … (tuliskan keterangan yang dimaksud).')],
  },
  {
    id: 'rekomendasi', nama: 'Surat rekomendasi', ragam: 'resmi', bentuk: 'judul', kode: 'SRK', judulSurat: 'SURAT REKOMENDASI', perihal: '',
    salamPembuka: '', pembuka: 'Yang bertanda tangan di bawah ini, {pengirim}, dengan ini memberikan rekomendasi kepada:', penutup: 'Demikian surat rekomendasi ini kami buat agar dapat dipergunakan sebagaimana mestinya.', salamPenutup: '',
    isi: () => [rincianBaru([['Nama', ''], ['Jabatan / Asal', '']]), paragrafBaru('Yang bersangkutan dikenal berakhlak baik dan layak untuk … (tuliskan tujuan rekomendasi).')],
  },
  {
    id: 'tidak-resmi', nama: 'Surat biasa (tidak resmi)', ragam: 'tidak_resmi', bentuk: 'surat', kode: 'SB', perihal: '',
    salamPembuka: SALAM_AWAL, pembuka: '', penutup: 'Demikian, terima kasih atas perhatiannya.', salamPenutup: SALAM_AKHIR,
    isi: () => [paragrafBaru('Tuliskan isi surat di sini.')],
  },
  {
    id: 'kosong', nama: 'Mulai dari kosong (isi bebas)', ragam: 'resmi', bentuk: 'surat', kode: 'SR', perihal: '',
    salamPembuka: '', pembuka: '', penutup: '', salamPenutup: '', isi: () => [],
  },
];

// {pengirim} → nama pada kop (yayasan / lembaga / unit); tanpa kop → "kami"
const isiTemplate = (s, pengirim) => String(s || '').replaceAll('{pengirim}', pengirim || 'kami');

// Patch yang diterapkan ke surat bila admin menekan "Terapkan kerangka". Tidak menyentuh penerima, tanggal, penandatangan.
export function terapkanTemplateSurat(id, s = {}, kop = {}) {
  const t = TEMPLATE_SURAT.find((x) => x.id === id) || TEMPLATE_SURAT[0];
  const pengirim = s.kopJenis === 'tanpa' ? '' : (kop.pengirim || kop.namaYayasan || '');
  const patch = {
    templateId: t.id, ragam: t.ragam, bentuk: t.bentuk, kodeJenis: t.kode, judulSurat: t.judulSurat || '', perihal: t.perihal,
    salamPembuka: t.salamPembuka, pembuka: isiTemplate(t.pembuka, pengirim), penutup: t.penutup, salamPenutup: t.salamPenutup, isi: t.isi().map(klonBlok),
  };
  if (t.ragam === 'tidak_resmi') { patch.kopJenis = 'tanpa'; if (!s.nomorUrut) patch.nomorMode = 'tanpa'; } else {
    if (s.kopJenis === 'tanpa') patch.kopJenis = 'yayasan';
    if (!s.nomorUrut && s.nomorMode === 'tanpa') patch.nomorMode = 'manual';
  }
  return patch;
}

export function suratBaru() {
  const t = TEMPLATE_SURAT[0];
  return {
    judul: '', status: 'Draf',
    ragam: 'resmi', bentuk: t.bentuk, templateId: t.id, kodeJenis: t.kode, judulSurat: '',
    kopJenis: 'yayasan', atasId: '', atasNama: '', kegiatanId: '', panitiaJudul: 'PANITIA PENYELENGGARAAN', panitiaAcara: '', panitiaLokasi: '', panitiaSekretariat: '', tampilLogo: true, ukuranKertas: 'a4', ukuranMode: 'otomatis', marginMode: 'anri', ukuranHuruf: 'sedang', fontSurat: 'times', fontArab: 'amiri',
    nomorMode: 'manual', nomor: '', nomorUrut: 0, kodeSurat: '', polaNomor: POLA_NOMOR,
    lampiran: '', perihal: t.perihal, kepada: 'Bapak/Ibu/Saudara/i', tempatTujuan: 'di Tempat',
    salamPembuka: t.salamPembuka, pembuka: t.pembuka, isi: t.isi().map(klonBlok), penutup: t.penutup, salamPenutup: t.salamPenutup,
    tempatSurat: '', tanggalSurat: tglHariIni(),
    ttd: [penandaBaru('Ketua'), penandaBaru('Sekretaris')], mengetahuiAktif: false, mengetahui: { jabatan: 'Ketua Yayasan', nama: '', asetId: '' },
    stempelId: '', stempelDi: '0', tembusan: '',
  };
}

// ---------- Kop ----------
// 'unit' (sub unit) dan 'lembaga' sama-sama dicari di daftar `institutions`; dataKop() yang mengurus tampilannya.
const kopUndangan = (s) => ({ ...s, kopJenis: s.kopJenis === 'unit' ? 'lembaga' : s.kopJenis });
// null = tanpa kop
export const dataKopSurat = (profil, s, lembaga = []) => (s.kopJenis === 'tanpa' ? null : dataKop(profil, kopUndangan(s), lembaga));
// Lembaga/unit pada kop sudah tidak ditemukan (dihapus / diganti nama): PDF harus ditolak, jangan diam-diam memakai kop yayasan.
export const kopSuratHilang = (s, lembaga = []) => kopHilang(kopUndangan(s), lembaga);

// Isi kop panitia (dan penandatangan Ketua + Sekretaris) dari dokumen kegiatan berkepanitiaan `panitia`.
// Hanya "saran awal": semua isian tetap bisa diubah admin.
export function isiKopDariKegiatan(k = {}) {
  const ketua = namaJabatan(k.struktur, /^ketua(\s+panitia)?$/i);
  const sekretaris = namaJabatan(k.struktur, /sekretaris/i);
  const nama = String(k.nama || '').trim();
  return {
    kopJenis: 'panitia', kegiatanId: k.id || '', panitiaAcara: nama, panitiaLokasi: String(k.lokasi || '').trim(),
    ttd: [penandaBaru('Ketua', ketua), penandaBaru('Sekretaris', sekretaris)],
  };
}

// ---------- Nomor surat ----------
const ROMAWI = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
export const bulanRomawi = (n) => ROMAWI[Number(n) - 1] || '';

// 'Yayasan Bina Masyarakat Gemilang' → 'YBMG' (kata sambung dibuang); satu kata → 4 huruf pertama
export function singkatan(nama) {
  const kata = String(nama || '').replace(/[^A-Za-z0-9\s]/g, ' ').split(/\s+/).filter((w) => w && !['dan', 'di', 'al', 'an', 'of', 'the'].includes(w.toLowerCase()));
  if (!kata.length) return '';
  if (kata.length === 1) return kata[0].slice(0, 4).toUpperCase();
  return kata.map((w) => w[0]).join('').toUpperCase().slice(0, 8);
}

export const kodeDefault = (namaKop, kodeJenis) => [singkatan(namaKop), kodeJenis].filter(Boolean).join('/');

export const tahunSurat = (tanggal) => (/^(\d{4})-\d{2}-\d{2}/.exec(String(tanggal || '')) || [])[1] || '';
const bulanSurat = (tanggal) => (/^\d{4}-(\d{2})-\d{2}/.exec(String(tanggal || '')) || [])[1] || '';

// ID dokumen penghitung: satu urutan per kode surat per tahun. '/' tidak boleh ada di ID dokumen Firestore.
export const kunciCounter = (tahun, kode) => `${tahun}_${String(kode || '').toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'UMUM'}`;

// formatNomor({urut:12, kode:'YBMG/SK', tanggal:'2026-11-20'}) → '012/YBMG/SK/XI/2026'
export function formatNomor({ urut, kode = '', tanggal = '', pola = POLA_NOMOR, digit = 3 }) {
  const no = String(Math.max(0, Math.floor(Number(urut) || 0))).padStart(digit, '0');
  return String(pola || POLA_NOMOR)
    .replaceAll('{no}', no)
    .replaceAll('{kode}', String(kode || '').trim())
    .replaceAll('{bulan}', bulanRomawi(bulanSurat(tanggal)))
    .replaceAll('{tahun}', tahunSurat(tanggal))
    .replace(/\/{2,}/g, '/')
    .replace(/^\/|\/$/g, '');
}

// ---------- Validasi ----------
export function validasiSurat(s) {
  if (!String(s.judul || '').trim() && !String(s.perihal || '').trim() && !String(s.judulSurat || '').trim()) return 'Isi judul internal, perihal, atau judul surat.';
  if (s.ragam === 'resmi' && s.bentuk === 'surat' && !String(s.perihal || '').trim()) return 'Surat resmi bentuk dinas wajib punya perihal.';
  if (s.bentuk === 'judul' && !String(s.judulSurat || '').trim()) return 'Isi judul surat (mis. SURAT TUGAS).';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(s.tanggalSurat || ''))) return 'Tanggal surat wajib diisi.';
  if ((s.kopJenis === 'lembaga' || s.kopJenis === 'unit') && !s.atasNama) return `Pilih ${s.kopJenis === 'unit' ? 'unit' : 'lembaga'} untuk kop, atau ganti jenis kop.`;
  if (s.kopJenis === 'panitia' && !String(s.panitiaAcara || '').trim()) return 'Isi nama acara untuk kop panitia (atau pilih kegiatan), atau ganti jenis kop.';
  if (s.nomorMode === 'otomatis') {
    if (!String(s.kodeSurat || '').trim()) return 'Isi kode surat untuk nomor otomatis (mis. YBMG/SK).';
    if (!String(s.polaNomor || POLA_NOMOR).includes('{no}')) return 'Pola nomor harus memuat {no}.';
  }
  if ((s.ttd || []).length > MAKS_PENANDA) return `Penandatangan maksimal ${MAKS_PENANDA} orang.`;
  if ((s.isi || []).length > MAKS_BLOK) return `Isi surat maksimal ${MAKS_BLOK} blok.`;
  if (JSON.stringify(s.isi || []).length > MAKS_KARAKTER) return 'Isi surat terlalu panjang untuk disimpan. Pecah menjadi beberapa surat atau jadikan lampiran PDF.';
  return '';
}

// Peringatan non-fatal untuk ditampilkan di editor
export function peringatanSurat(s) {
  const w = [];
  if (s.ragam === 'resmi' && s.kopJenis === 'tanpa') w.push('Surat resmi tanpa kop. Pilih jenis kop bila surat ini harus berkop.');
  if (s.ragam === 'resmi' && s.nomorMode === 'tanpa') w.push('Surat resmi tanpa nomor.');
  if (s.ragam === 'resmi' && !(s.ttd || []).some((t) => String(t.nama || '').trim() || t.asetId)) w.push('Belum ada nama penandatangan.');
  if (blokTerisi(s.isi).length === 0 && !String(s.pembuka || '').trim()) w.push('Isi surat masih kosong.');
  if ((s.isi || []).some((b) => /…/.test(`${b.teks || ''}${(b.baris || []).map((r) => r.nilai).join('')}`)) || /…/.test(`${s.pembuka || ''}${s.perihal || ''}`)) w.push('Masih ada tanda “…” bekas kerangka yang belum diisi.');
  return w;
}

// ---------- Ringkasan & jejak audit ----------
export const ringkasLog = (s) => ({ judul: s.judul || s.perihal || s.judulSurat || '', nomor: s.nomor || '', status: s.status || 'Draf', ragam: s.ragam || '', kop: s.kopJenis === 'lembaga' || s.kopJenis === 'unit' ? s.atasNama || '' : s.kopJenis === 'panitia' ? `panitia: ${s.panitiaAcara || ''}` : s.kopJenis || '', tanggalSurat: s.tanggalSurat || '' });
export const namaSurat = (s) => String(s.judul || s.judulSurat || s.perihal || 'Surat').trim();
export const ringkasSurat = (s) => [s.nomor, tglPanjang(s.tanggalSurat), s.ragam === 'tidak_resmi' ? 'Tidak resmi' : 'Resmi'].filter(Boolean).join(' · ');

// ---------- Teks WhatsApp ----------
export function teksSurat({ s, kop = {} }) {
  const out = [];
  const judul = String(s.bentuk === 'judul' ? s.judulSurat : s.perihal || '').trim();
  if (s.kopJenis !== 'tanpa' && kop.namaYayasan) out.push(`*${kop.namaYayasan}*`);
  if (s.kopJenis === 'panitia') (kop.kopBaris || []).forEach((b) => out.push(b));
  if (judul) out.push(`*${judul.toUpperCase()}*`);
  if (s.nomor) out.push(`Nomor: ${s.nomor}`);
  if (s.bentuk === 'surat') {
    if (s.nomor && s.lampiran) out.push(`Lampiran: ${s.lampiran}`);
    if (String(s.kepada || '').trim()) out.push('', `Kepada Yth. ${String(s.kepada).trim()}${s.tempatTujuan ? ` ${s.tempatTujuan}` : ''}`);
  }
  if (s.salamPembuka) out.push('', s.salamPembuka);
  if (s.pembuka) out.push('', s.pembuka);
  blokTerisi(s.isi).forEach((b) => {
    out.push('');
    if (b.tipe === 'daftar') butirDaftar(b.teks).forEach((t, i) => out.push(`${penanda(b.gaya, i)} ${t}`));
    else if (b.tipe === 'rincian') barisRincian(b).forEach(([l, v]) => out.push(`• *${l}:* ${v || '-'}`));
    else out.push(String(b.teks).trim());
  });
  if (s.penutup) out.push('', s.penutup);
  if (s.salamPenutup) out.push('', s.salamPenutup);
  const ttd = (s.ttd || []).filter((t) => String(t.nama || '').trim());
  if (ttd.length) { out.push(''); ttd.forEach((t) => out.push(`${t.jabatan ? `${t.jabatan}: ` : ''}${t.nama}`)); }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
