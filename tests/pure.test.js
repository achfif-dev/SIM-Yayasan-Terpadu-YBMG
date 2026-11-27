import { describe, it, expect } from 'vitest';
import { DANA, danaDariJenis, gabungBidang, normBidang, normDana } from '../lib/bidang';
import { normHp, terbilang, tglPanjang } from '../lib/kegiatan';
import { buildReport, rincianLembaga } from '../lib/laporan';
import { idLembaga } from '../lib/lembaga';
import { hidupkan, serial } from '../lib/cadangan';
import { hitungRingkasan } from '../lib/ringkasan';
import { hapusLatarPiksel, kotakIsi, muatKotak } from '../lib/ttd';
import * as U from '../lib/undangan';

describe('bidang & dana', () => {
  it('memetakan nama kategori lama ke bidang sekarang', () => {
    expect(normBidang('Masjid')).toBe('Keagamaan');
    expect(normBidang('Pendidikan')).toBe('Sosial');
    expect(gabungBidang({ Masjid: { masuk: 100, keluar: 10 }, Foo: { masuk: 9, keluar: 9 } }).Keagamaan).toEqual({ masuk: 100, keluar: 10 });
  });
  it('zakat dan wakaf tidak jatuh ke dana tidak terikat', () => {
    expect(danaDariJenis('Zakat')).toBe('Zakat');
    expect(danaDariJenis('Wakaf')).toBe('Wakaf');
    expect(danaDariJenis('Infaq & Shodaqoh')).toBe('Tidak terikat');
    expect(normDana(undefined)).toBe('Tidak terikat');
    expect(DANA).toHaveLength(4);
  });
});

describe('kegiatan', () => {
  it('terbilang', () => {
    expect(terbilang(1000)).toBe('Seribu rupiah');
    expect(terbilang(1001000)).toBe('Satu juta seribu rupiah');
    expect(terbilang(2500000)).toBe('Dua juta lima ratus ribu rupiah');
  });
  it('nomor WhatsApp & tanggal', () => {
    expect(normHp('0812-3456-789')).toBe('628123456789');
    expect(tglPanjang('2026-11-20')).toBe('20 November 2026');
    expect(tglPanjang('2026-13-45')).toBe('2026-13-45'); // bulan tak valid: dikembalikan apa adanya
  });
});

describe('laporan kas', () => {
  const lembaga = [{ id: 'L1', namaLembaga: 'Masjid Al-Falah (baru)', kategori: 'Keagamaan' }];
  const trx = [
    { tanggal: '2026-01-10', tipe: 'masuk', kategoriUnit: 'Keagamaan', jumlah: 1000, dana: 'Zakat', unitId: 'Masjid Al-Falah (lama)', lembagaId: 'L1' },
    { tanggal: '2026-01-11', tipe: 'masuk', kategoriUnit: 'Keagamaan', jumlah: 500 },
    { tanggal: '2026-01-12', tipe: 'keluar', kategoriUnit: 'Keagamaan', jumlah: 200, dana: 'Zakat' },
  ];
  it('memisahkan saldo per jenis dana', () => {
    const r = buildReport(trx, { unit: 'Semua', tahun: 2026, bulan: 'Semua', lembaga });
    const z = r.perDana.find((d) => d.label === 'Zakat');
    const u = r.perDana.find((d) => d.label === 'Tidak terikat');
    expect(z.saldoAkhir).toBe(800);
    expect(u.saldoAkhir).toBe(500);
    expect(r.saldoAkhir).toBe(1300);
  });
  it('riwayat tetap tersambung ke lembaga walau namanya diganti (lembagaId)', () => {
    const r = rincianLembaga(trx.slice(0, 1), lembaga);
    expect(r[0].label).toBe('Masjid Al-Falah (baru)');
    expect(r[0].masuk).toBe(1000);
  });
  it('idLembaga mencari menurut nama tanpa peduli huruf besar/kecil', () => {
    expect(idLembaga(' masjid al-falah (baru) ', lembaga)).toBe('L1');
    expect(idLembaga('tidak ada', lembaga)).toBe('');
  });
});

describe('ringkasan & cadangan', () => {
  it('ringkasan menjumlah per bidang dan per bulan', () => {
    const r = hitungRingkasan([{ tanggal: '2026-01-10', tipe: 'masuk', kategoriUnit: 'Masjid', jumlah: 100 }, { tanggal: '2026-01-11', tipe: 'keluar', kategoriUnit: 'Sosial', jumlah: 30 }]);
    expect(r.total.Keagamaan.masuk).toBe(100);
    expect(r.bulan['2026-01'].Sosial.keluar).toBe(30);
  });
  it('serial/hidupkan menjaga Timestamp bolak-balik', () => {
    const ts = { seconds: 1, toDate: () => new Date('2026-01-01T00:00:00Z') };
    const j = serial({ a: ts, b: [1, undefined] });
    expect(j.a).toEqual({ __ts: '2026-01-01T00:00:00.000Z' });
    expect(hidupkan(j, (ms) => ms).a).toBe(Date.parse('2026-01-01T00:00:00Z'));
  });
});

describe('tanda tangan & stempel', () => {
  it('menghapus latar kertas tetapi mempertahankan tinta', () => {
    // piksel: kertas putih, kertas abu terang, tinta biru tua, stempel merah muda
    const px = new Uint8ClampedArray([255, 255, 255, 255, 230, 230, 230, 255, 20, 30, 120, 255, 230, 120, 140, 255]);
    hapusLatarPiksel(px, 200);
    expect(px[3]).toBe(0);
    expect(px[7]).toBe(0);
    expect(px[11]).toBe(255);
    expect(px[15]).toBe(255);
  });
  it('memangkas ke goresan dan menangani gambar kosong', () => {
    const w = 10; const h = 8;
    const px = new Uint8ClampedArray(w * h * 4);
    px[(3 * w + 4) * 4 + 3] = 255;
    px[(5 * w + 6) * 4 + 3] = 255;
    const k = kotakIsi(px, w, h);
    expect(k.x).toBeLessThanOrEqual(4);
    expect(k.x + k.w).toBeGreaterThanOrEqual(7);
    expect(k.y).toBeLessThanOrEqual(3);
    expect(kotakIsi(new Uint8ClampedArray(w * h * 4), w, h)).toBeNull();
  });
  it('mengecilkan gambar tanpa mengubah perbandingan', () => {
    expect(muatKotak(200, 100, 40, 40)).toEqual({ w: 40, h: 20 });
    expect(muatKotak(0, 10, 40, 40)).toEqual({ w: 0, h: 0 });
  });
});

describe('undangan', () => {
  it('hari & tanggal & waktu', () => {
    expect(U.namaHari('2026-11-20')).toBe("Jum'at");
    expect(U.hariTanggal('2026-11-20', '')).toBe("Jum'at, 20 November 2026");
    expect(U.hariTanggal('2026-11-20', '2026-11-21')).toContain('s.d. Sabtu, 21 November 2026');
    expect(U.waktuTeks('08:00', '')).toBe('08.00 WIB s.d. selesai');
    expect(U.waktuTeks('19:30', '21:30', 'WITA')).toBe('19.30 – 21.30 WITA');
    expect(U.waktuTeks('', '')).toBe('');
  });
  it('mengisi dari kegiatan berkepanitiaan lalu tetap bisa diubah', () => {
    const k = { id: 'k1', nama: 'Maulid 1448 H', tanggal: '2026-08-25', lokasi: 'Masjid Jami', struktur: [{ jabatan: 'Ketua Panitia', nama: 'Ahmad' }, { jabatan: 'Sekretaris', nama: 'Fauzi' }] };
    const p = U.isiDariKegiatan(k);
    expect(p.tipe).toBe('kegiatan');
    expect(p.kopJenis).toBe('panitia');
    expect(p.ttd.map((s) => s.nama)).toEqual(['Ahmad', 'Fauzi']);
    expect(p.pembuka).toContain('Maulid 1448 H');
    expect(p.tempat).toBe('Masjid Jami');
  });
  it('kop mengikuti jenis: yayasan, lembaga, panitia', () => {
    const profil = { namaYayasan: 'Yayasan A', logoUrl: 'y.png' };
    const lembaga = [{ namaLembaga: 'MI B', logoUrl: 'mi.png' }];
    expect(U.dataKop(profil, { kopJenis: 'yayasan' }, lembaga).namaYayasan).toBe('Yayasan A');
    const l = U.dataKop(profil, { kopJenis: 'lembaga', atasNama: 'MI B' }, lembaga);
    expect(l.namaYayasan).toBe('MI B');
    expect(l.logoUrl).toBe('mi.png');
    expect(l.statusHukum).toContain('Yayasan A');
    expect(U.dataKop(profil, { kopJenis: 'panitia', kegiatanNama: 'Maulid' }, lembaga).namaYayasan).toBe('PANITIA MAULID');
  });
  it('daftar penerima: bersih, tanpa duplikat, dan ada cadangan bila kosong', () => {
    expect(U.daftarPenerima('1. Bapak A\n- Ibu B\n\nbapak a\n')).toEqual(['Bapak A', 'Ibu B']);
    expect(U.penerimaFinal({ penerimaMode: 'daftar', penerimaDaftar: '', kepada: '' })).toEqual(['Bapak/Ibu/Saudara/i']);
    expect(U.penerimaFinal({ penerimaMode: 'daftar', penerimaDaftar: 'X\nY' })).toEqual(['X', 'Y']);
  });
  it('validasi dan teks WhatsApp', () => {
    expect(U.validasiUndangan({ acara: '', judul: '' })).toMatch(/nama acara/i);
    expect(U.validasiUndangan({ acara: 'X', tanggal: '2026-01-02', tanggalSelesai: '2026-01-01' })).toMatch(/tanggal selesai/i);
    expect(U.validasiUndangan({ acara: 'X', tanggal: '2026-01-02', jamMulai: '10:00', jamSelesai: '09:00' })).toMatch(/jam selesai/i);
    const u = { ...U.undanganBaru(), acara: 'Rapat Pengurus', tanggal: '2026-11-20', jamMulai: '19:30', tempat: 'Aula', rincian: [{ id: 'a', label: 'Pakaian', nilai: 'Bebas rapi' }] };
    expect(U.validasiUndangan(u)).toBe('');
    const t = U.teksUndangan({ u, kop: { namaYayasan: 'Yayasan A' }, nama: 'Bapak A' });
    expect(t).toContain('Kepada Yth. Bapak A');
    expect(t).toContain("Jum'at, 20 November 2026");
    expect(t).toContain('*Pakaian:* Bebas rapi');
  });
});
