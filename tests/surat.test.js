import { describe, it, expect } from 'vitest';
import { KOLEKSI } from '../lib/cadangan';
import { cariLembaga, dataKop, kopHilang } from '../lib/undangan';
import {
  POLA_NOMOR, TEMPLATE_SURAT, blokTerisi, bulanRomawi, butirDaftar, dataKopSurat, formatNomor, isiKopDariKegiatan, kodeDefault, kopSuratHilang, kunciCounter,
  paragrafBaru, penanda, peringatanSurat, rincianBaru, singkatan, suratBaru, teksSurat, terapkanTemplateSurat, validasiSurat,
} from '../lib/surat';

const profil = { namaYayasan: 'Yayasan Bina Masyarakat Gemilang', statusHukum: 'SK AHU-123', alamat: 'Jl. Yayasan 1', telepon: '0311', email: 'y@x.id', logoUrl: 'https://x/y.png' };
const lembaga = [
  { id: 'L1', namaLembaga: 'Masjid Al-Falah', kategori: 'Keagamaan', alamat: 'Jl. Masjid 2', telepon: '', email: '' },
  { id: 'U1', namaLembaga: 'TPQ Al-Falah', indukId: 'L1', jenis: 'Unit', logoUrl: 'https://x/tpq.png' },
  { id: 'L2', namaLembaga: 'Panti Asuhan', kategori: 'Sosial' },
];
const siap = (patch = {}) => ({ ...suratBaru(), perihal: 'Permohonan izin', tanggalSurat: '2026-11-20', ...patch });

describe('nomor surat', () => {
  it('romawi bulan', () => {
    expect(bulanRomawi(1)).toBe('I');
    expect(bulanRomawi('11')).toBe('XI');
    expect(bulanRomawi(13)).toBe('');
  });
  it('formatNomor mengikuti pola dan mengisi nol di depan', () => {
    expect(formatNomor({ urut: 12, kode: 'YBMG/SK', tanggal: '2026-11-20' })).toBe('012/YBMG/SK/XI/2026');
    expect(formatNomor({ urut: 1, kode: 'A', tanggal: '2026-01-05', pola: 'No. {no}/{kode}/{tahun}' })).toBe('No. 001/A/2026');
    expect(formatNomor({ urut: 1234, kode: 'A', tanggal: '2026-01-05' })).toBe('1234/A/I/2026');
  });
  it('formatNomor tidak meninggalkan garis miring ganda bila kode kosong', () => {
    expect(formatNomor({ urut: 3, kode: '', tanggal: '2026-02-01' })).toBe('003/II/2026');
  });
  it('kunciCounter aman sebagai ID dokumen (tanpa "/") dan terpisah per kode & tahun', () => {
    expect(kunciCounter('2026', 'YBMG/SK')).toBe('2026_YBMG-SK');
    expect(kunciCounter('2026', 'ybmg/sk')).toBe('2026_YBMG-SK');
    expect(kunciCounter('2027', 'YBMG/SK')).not.toBe(kunciCounter('2026', 'YBMG/SK'));
    expect(kunciCounter('2026', '')).toBe('2026_UMUM');
    expect(kunciCounter('2026', 'a/b').includes('/')).toBe(false);
  });
  it('singkatan & kode bawaan', () => {
    expect(singkatan('Yayasan Bina Masyarakat Gemilang')).toBe('YBMG');
    expect(singkatan('Majelis Taklim dan Dzikir')).toBe('MTD');
    expect(singkatan('Masjid')).toBe('MASJ');
    expect(singkatan('')).toBe('');
    expect(kodeDefault('Yayasan Bina Masyarakat Gemilang', 'SK')).toBe('YBMG/SK');
  });
});

describe('blok isi', () => {
  it('butirDaftar membuang awalan nomor/butir yang diketik sendiri dan baris kosong', () => {
    expect(butirDaftar('1. Satu\n2) Dua\n- Tiga\n• Empat\na. Lima\n\n  Enam  ')).toEqual(['Satu', 'Dua', 'Tiga', 'Empat', 'Lima', 'Enam']);
    expect(butirDaftar('')).toEqual([]);
  });
  it('penanda daftar menurut gaya', () => {
    expect([0, 1, 2].map((i) => penanda('angka', i))).toEqual(['1.', '2.', '3.']);
    expect([0, 1, 2].map((i) => penanda('huruf', i))).toEqual(['a.', 'b.', 'c.']);
    expect(penanda('titik', 5)).toBe('•');
  });
  it('blokTerisi membuang blok kosong', () => {
    const isi = [paragrafBaru('  '), paragrafBaru('Ada'), rincianBaru([['', 'x']]), rincianBaru([['Nama', '']])];
    expect(blokTerisi(isi)).toHaveLength(2);
  });
});

describe('kerangka (template)', () => {
  it('ID kerangka unik dan setiap kerangka bisa diterapkan', () => {
    const ids = TEMPLATE_SURAT.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    ids.forEach((id) => expect(terapkanTemplateSurat(id, suratBaru(), { namaYayasan: 'YBMG' }).templateId).toBe(id));
  });
  it('mengganti {pengirim} dengan nama kop, dan "kami" bila tanpa kop', () => {
    expect(terapkanTemplateSurat('tugas', siap(), { namaYayasan: 'Masjid Al-Falah' }).pembuka).toContain('Masjid Al-Falah');
    expect(terapkanTemplateSurat('tugas', siap({ kopJenis: 'tanpa' }), { namaYayasan: 'Masjid Al-Falah' }).pembuka).toContain('kami');
    expect(terapkanTemplateSurat('tugas', siap(), {}).pembuka).not.toContain('{pengirim}');
  });
  it('kerangka tidak resmi mematikan kop & nomor; kembali ke resmi memulihkannya', () => {
    const t = terapkanTemplateSurat('tidak-resmi', siap(), {});
    expect(t).toMatchObject({ ragam: 'tidak_resmi', kopJenis: 'tanpa', nomorMode: 'tanpa' });
    const r = terapkanTemplateSurat('resmi-umum', siap({ ...t }), {});
    expect(r).toMatchObject({ ragam: 'resmi', kopJenis: 'yayasan', nomorMode: 'manual' });
  });
  it('tidak menyentuh penerima, tanggal, penandatangan, maupun nomor yang sudah terbit', () => {
    const t = terapkanTemplateSurat('tidak-resmi', siap({ nomorUrut: 7, nomorMode: 'otomatis' }), {});
    ['kepada', 'tanggalSurat', 'ttd', 'tempatSurat', 'nomor', 'nomorUrut'].forEach((k) => expect(t).not.toHaveProperty(k));
    expect(t.nomorMode).toBeUndefined(); // surat bernomor tidak boleh kehilangan mode nomor
  });
  it('blok hasil kerangka punya ID baru tiap diterapkan', () => {
    const a = terapkanTemplateSurat('tugas', siap(), {}).isi;
    const b = terapkanTemplateSurat('tugas', siap(), {}).isi;
    expect(a[0].id).not.toBe(b[0].id);
    expect(a[0].baris[0].id).not.toBe(b[0].baris[0].id);
  });
});

describe('validasiSurat', () => {
  it('surat baru yang lengkap lolos', () => expect(validasiSurat(siap())).toBe(''));
  it('surat resmi bentuk dinas wajib perihal', () => expect(validasiSurat(siap({ perihal: '' }))).toMatch(/perihal/i));
  it('bentuk bertajuk wajib judul surat', () => expect(validasiSurat(siap({ bentuk: 'judul', judulSurat: '' }))).toMatch(/judul surat/i));
  it('tanggal wajib dan berformat YYYY-MM-DD', () => {
    expect(validasiSurat(siap({ tanggalSurat: '' }))).toMatch(/tanggal/i);
    expect(validasiSurat(siap({ tanggalSurat: '20-11-2026' }))).toMatch(/tanggal/i);
  });
  it('kop lembaga/unit wajib memilih lembaganya', () => {
    expect(validasiSurat(siap({ kopJenis: 'lembaga' }))).toMatch(/lembaga/i);
    expect(validasiSurat(siap({ kopJenis: 'unit' }))).toMatch(/unit/i);
    expect(validasiSurat(siap({ kopJenis: 'lembaga', atasNama: 'Masjid Al-Falah' }))).toBe('');
  });
  it('nomor otomatis butuh kode dan pola yang memuat {no}', () => {
    expect(validasiSurat(siap({ nomorMode: 'otomatis', kodeSurat: '' }))).toMatch(/kode/i);
    expect(validasiSurat(siap({ nomorMode: 'otomatis', kodeSurat: 'A', polaNomor: '{kode}/{tahun}' }))).toMatch(/\{no\}/);
    expect(validasiSurat(siap({ nomorMode: 'otomatis', kodeSurat: 'A', polaNomor: POLA_NOMOR }))).toBe('');
  });
  it('membatasi penandatangan, jumlah blok, dan ukuran isi', () => {
    expect(validasiSurat(siap({ ttd: [1, 2, 3, 4].map((i) => ({ id: String(i) })) }))).toMatch(/Penandatangan/);
    expect(validasiSurat(siap({ isi: Array.from({ length: 61 }, () => paragrafBaru('x')) }))).toMatch(/blok/);
    expect(validasiSurat(siap({ isi: [paragrafBaru('x'.repeat(200001))] }))).toMatch(/terlalu panjang/);
  });
  it('surat tidak resmi tanpa perihal tetap boleh asalkan ada judul internal', () => {
    expect(validasiSurat(siap({ ragam: 'tidak_resmi', perihal: '', judul: 'Surat ke Pak RT' }))).toBe('');
  });
});

describe('peringatanSurat', () => {
  it('memberi tahu bekas kerangka "…", tanpa kop/nomor/penandatangan', () => {
    const w = peringatanSurat(siap({ kopJenis: 'tanpa', nomorMode: 'tanpa', pembuka: 'Dengan hormat …' }));
    expect(w.join(' ')).toMatch(/tanpa kop/);
    expect(w.join(' ')).toMatch(/tanpa nomor/);
    expect(w.join(' ')).toMatch(/penandatangan/);
    expect(w.join(' ')).toMatch(/…/);
  });
  it('surat tidak resmi tidak diperingatkan soal kop/nomor', () => {
    const w = peringatanSurat(siap({ ragam: 'tidak_resmi', kopJenis: 'tanpa', nomorMode: 'tanpa', isi: [paragrafBaru('isi')], ttd: [{ id: 'a', jabatan: '', nama: 'Ahmad', asetId: '' }] }));
    expect(w).toEqual([]);
  });
});

describe('kop surat (atas nama yayasan / lembaga / unit)', () => {
  it('yayasan memakai profil apa adanya; tanpa kop = null', () => {
    expect(dataKopSurat(profil, siap({ kopJenis: 'yayasan' }), lembaga)).toEqual(profil);
    expect(dataKopSurat(profil, siap({ kopJenis: 'tanpa' }), lembaga)).toBeNull();
  });
  it('lembaga: nama & kontak lembaga sendiri, naungan yayasan', () => {
    const k = dataKopSurat(profil, siap({ kopJenis: 'lembaga', atasId: 'L1', atasNama: 'Masjid Al-Falah' }), lembaga);
    expect(k.namaYayasan).toBe('Masjid Al-Falah');
    expect(k.alamat).toBe('Jl. Masjid 2');
    expect(k.telepon).toBe(''); // kontak tidak dicampur dengan kontak yayasan
    expect(k.statusHukum).toContain('Di bawah naungan Yayasan Bina Masyarakat Gemilang');
    expect(k.statusHukum).toContain('SK AHU-123');
    expect(k.logoUrl).toBe(profil.logoUrl); // lembaga tanpa logo → logo yayasan
  });
  it('lembaga tanpa kontak sendiri memakai kontak yayasan', () => {
    const k = dataKopSurat(profil, siap({ kopJenis: 'lembaga', atasId: 'L2', atasNama: 'Panti Asuhan' }), lembaga);
    expect(k).toMatchObject({ alamat: 'Jl. Yayasan 1', telepon: '0311', email: 'y@x.id' });
  });
  it('unit (sub unit) menyebut induknya dan memakai logonya sendiri', () => {
    const k = dataKopSurat(profil, siap({ kopJenis: 'unit', atasId: 'U1', atasNama: 'TPQ Al-Falah' }), lembaga);
    expect(k.namaYayasan).toBe('TPQ Al-Falah');
    expect(k.statusHukum).toContain('Unit di bawah Masjid Al-Falah');
    expect(k.logoUrl).toBe('https://x/tpq.png');
  });
  it('tetap ketemu lewat ID walau lembaganya diganti nama', () => {
    const diganti = lembaga.map((l) => (l.id === 'L1' ? { ...l, namaLembaga: 'Masjid Jami Al-Falah' } : l));
    const s = siap({ kopJenis: 'lembaga', atasId: 'L1', atasNama: 'Masjid Al-Falah' });
    expect(kopSuratHilang(s, diganti)).toBe(false);
    expect(dataKopSurat(profil, s, diganti).namaYayasan).toBe('Masjid Jami Al-Falah');
  });
  it('surat lama tanpa atasId dicocokkan lewat nama; bila sudah tak ada → terdeteksi hilang (bukan diam-diam kop yayasan)', () => {
    const lama = siap({ kopJenis: 'lembaga', atasNama: 'Masjid Al-Falah' });
    expect(kopSuratHilang(lama, lembaga)).toBe(false);
    const hilang = siap({ kopJenis: 'lembaga', atasId: 'X', atasNama: 'Lembaga Yang Dihapus' });
    expect(kopSuratHilang(hilang, lembaga)).toBe(true);
    expect(kopSuratHilang(siap({ kopJenis: 'yayasan' }), lembaga)).toBe(false);
    expect(kopSuratHilang(siap({ kopJenis: 'tanpa' }), lembaga)).toBe(false);
  });
  it('dataKop & kopHilang untuk undangan lama (hanya atasNama) tetap bekerja', () => {
    const u = { kopJenis: 'lembaga', atasNama: 'Panti Asuhan' };
    expect(cariLembaga(u, lembaga).id).toBe('L2');
    expect(dataKop(profil, u, lembaga).namaYayasan).toBe('Panti Asuhan');
    expect(kopHilang({ kopJenis: 'lembaga', atasNama: 'Tidak Ada' }, lembaga)).toBe(true);
    expect(kopHilang({ kopJenis: 'yayasan' }, lembaga)).toBe(false);
  });
});

describe('teks WhatsApp surat', () => {
  it('memuat kop, nomor, penerima, isi berbagai blok, dan penandatangan', () => {
    const s = siap({
      nomor: '001/A/XI/2026', kepada: 'Bapak H. Ahmad', perihal: 'Permohonan izin',
      isi: [paragrafBaru('Kami mohon izin.'), { id: 'd', tipe: 'daftar', gaya: 'huruf', teks: 'Lokasi\nWaktu' }, rincianBaru([['Tempat', 'Aula']])],
      ttd: [{ id: 't', jabatan: 'Ketua', nama: 'Ust. Ali', asetId: '' }],
    });
    const t = teksSurat({ s, kop: profil });
    expect(t).toContain('*Yayasan Bina Masyarakat Gemilang*');
    expect(t).toContain('*PERMOHONAN IZIN*');
    expect(t).toContain('Nomor: 001/A/XI/2026');
    expect(t).toContain('Kepada Yth. Bapak H. Ahmad di Tempat');
    expect(t).toContain('a. Lokasi');
    expect(t).toContain('b. Waktu');
    expect(t).toContain('• *Tempat:* Aula');
    expect(t).toContain('Ketua: Ust. Ali');
    expect(t).not.toMatch(/\n{3,}/);
  });
  it('tanpa kop tidak mencetak nama yayasan; bentuk bertajuk memakai judul surat', () => {
    const t = teksSurat({ s: siap({ kopJenis: 'tanpa', bentuk: 'judul', judulSurat: 'Surat Tugas' }), kop: profil });
    expect(t).not.toContain('Yayasan Bina');
    expect(t).toContain('*SURAT TUGAS*');
  });
});

describe('cadangan', () => {
  it('surat ikut cadangan & pemulihan; penghitung nomor hanya arsip', () => {
    expect(KOLEKSI.some((k) => k.id === 'surat' && k.pulihkan)).toBe(true);
    expect(KOLEKSI.some((k) => k.id === 'surat_nomor' && !k.pulihkan)).toBe(true);
  });
});

describe('kop panitia kegiatan (format surat kepanitiaan)', () => {
  const profil = { namaYayasan: 'Yayasan A', alamat: 'Jl. Raya 1', telepon: '0852', logoUrl: 'y.png' };
  const masjid = [{ id: 'M1', namaLembaga: "Masjid Jami' Bahrul Muttaqin", logoUrl: 'm.png', alamat: 'Gilipari Ujung Piring', telepon: '08123' }];
  const pan = (o = {}) => siap({ kopJenis: 'panitia', panitiaJudul: 'PANITIA PENYELENGGARAAN', panitiaAcara: "Peringatan Isro' Mi'roj Nabi Muhammad SAW", panitiaLokasi: "Masjid Jami' Bahrul Muttaqin Gilipari Ujung Piring Bangkalan", ...o });
  it('judul tebal, baris acara & lokasi, lalu kotak sekretariat', () => {
    const k = dataKopSurat(profil, pan(), []);
    expect(k.namaYayasan).toBe('PANITIA PENYELENGGARAAN');
    expect(k.kopBaris).toEqual(["PERINGATAN ISRO' MI'ROJ NABI MUHAMMAD SAW", "Masjid Jami' Bahrul Muttaqin Gilipari Ujung Piring Bangkalan"]);
    expect(k.sekretariat).toContain('Sekretariat Yayasan A');
    expect(k.pengirim).toBe("Panitia Peringatan Isro' Mi'roj Nabi Muhammad SAW");
  });
  it('lembaga induk memberi logo & alamat sekretariat; teks sekretariat manual didahulukan', () => {
    const k = dataKopSurat(profil, pan({ atasId: 'M1', atasNama: "Masjid Jami' Bahrul Muttaqin" }), masjid);
    expect(k.logoUrl).toBe('m.png');
    expect(k.sekretariat).toContain('Gilipari Ujung Piring');
    expect(dataKopSurat(profil, pan({ panitiaSekretariat: 'Sekretariat X. Tlp. 1' }), []).sekretariat).toBe('Sekretariat X. Tlp. 1');
  });
  it('judul kosong kembali ke PANITIA PENYELENGGARAAN; tidak dianggap kop hilang', () => {
    expect(dataKopSurat(profil, pan({ panitiaJudul: ' ' }), []).namaYayasan).toBe('PANITIA PENYELENGGARAAN');
    expect(kopSuratHilang(pan({ atasId: 'X' }), [])).toBe(false);
  });
  it('wajib mengisi nama acara', () => {
    expect(validasiSurat(pan({ panitiaAcara: '' }))).toMatch(/nama acara/i);
    expect(validasiSurat(pan())).toBe('');
  });
  it('isi dari kegiatan: acara, lokasi, Ketua & Sekretaris', () => {
    const p = isiKopDariKegiatan({ id: 'K1', nama: 'Isro Miroj', lokasi: 'Masjid Jami', struktur: [{ jabatan: 'Ketua Panitia', nama: 'M Ridwan' }, { jabatan: 'Sekretaris', nama: 'H. Romlan' }] });
    expect(p).toMatchObject({ kopJenis: 'panitia', kegiatanId: 'K1', panitiaAcara: 'Isro Miroj', panitiaLokasi: 'Masjid Jami' });
    expect(p.ttd.map((x) => [x.jabatan, x.nama])).toEqual([['Ketua', 'M Ridwan'], ['Sekretaris', 'H. Romlan']]);
  });
  it('undangan lama (tanpa panitiaAcara) tetap memakai kop "PANITIA <ACARA>"', () => {
    expect(dataKop(profil, { kopJenis: 'panitia', kegiatanNama: 'Maulid' }, []).namaYayasan).toBe('PANITIA MAULID');
  });
});
