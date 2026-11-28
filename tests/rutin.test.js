import { describe, it, expect } from 'vitest';
import { antara, polaTeks, validasiRutin, FREKUENSI } from '../lib/rutin';
import { rrule } from '../lib/kalender';

describe('rutin tiap N bulan (Masehi)', () => {
  const dasar = { judul: 'Pengajian', mulai: '2026-11-28', tanggal: 1 };
  it('4 bulan sekali: kemunculan pertama = tgl 1 setelah mulai, lalu tiap 4 bulan', () => {
    const r = { ...dasar, frekuensi: 'bulanan_4' };
    expect(antara(r, '2026-11-28', '2027-12-31')).toEqual(['2026-12-01', '2027-04-01', '2027-08-01', '2027-12-01']);
  });
  it('2, 3 dan 5 bulan sekali', () => {
    expect(antara({ ...dasar, frekuensi: 'bulanan_2' }, '2026-11-28', '2027-06-30')).toEqual(['2026-12-01', '2027-02-01', '2027-04-01', '2027-06-01']);
    expect(antara({ ...dasar, frekuensi: 'bulanan_3' }, '2026-11-28', '2027-12-31')).toEqual(['2026-12-01', '2027-03-01', '2027-06-01', '2027-09-01', '2027-12-01']);
    expect(antara({ ...dasar, frekuensi: 'bulanan_5' }, '2026-11-28', '2027-12-31')).toEqual(['2026-12-01', '2027-05-01', '2027-10-01']);
  });
  it('bila tanggal bulan mulai belum lewat, bulan mulai dihitung', () => {
    expect(antara({ ...dasar, frekuensi: 'bulanan_3', mulai: '2026-11-01' }, '2026-11-01', '2027-06-30')).toEqual(['2026-11-01', '2027-02-01', '2027-05-01']);
  });
  it('tanggal 31 memakai hari terakhir bulan', () => {
    expect(antara({ ...dasar, frekuensi: 'bulanan_3', tanggal: 31, mulai: '2026-01-01' }, '2026-01-01', '2026-12-31')).toEqual(['2026-01-31', '2026-04-30', '2026-07-31', '2026-10-31']);
  });
  it('teks pola, RRULE, validasi', () => {
    const r = { ...dasar, frekuensi: 'bulanan_4' };
    expect(polaTeks(r)).toBe('Setiap 4 bulan sekali, tanggal 1');
    expect(rrule(r)).toBe('FREQ=MONTHLY;INTERVAL=4;BYMONTHDAY=1');
    expect(validasiRutin({ ...r, tanggal: 40 })).not.toBe('');
    expect(validasiRutin(r)).toBe('');
  });
  it('opsi dropdown tersedia', () => {
    const v = FREKUENSI.map((x) => x.value);
    ['bulanan_2', 'bulanan_3', 'bulanan_4', 'bulanan_5', 'hijriah_bulanan_2', 'hijriah_bulanan_5'].forEach((x) => expect(v).toContain(x));
  });
});

describe('rutin tiap N bulan Hijriah', () => {
  const r = { judul: 'Pengajian Umum', frekuensi: 'hijriah_bulanan_4', tanggalDaftar: '1', mulai: '2026-11-28', geserHijri: '0' };
  it('jarak antar kemunculan = 4 bulan Hijriah (≈ 118–120 hari) dan jatuh di tgl 1 Hijriah', () => {
    const t = antara(r, '2026-11-28', '2028-12-31');
    expect(t.length).toBeGreaterThanOrEqual(5);
    for (let i = 1; i < t.length; i += 1) {
      const selisih = (new Date(t[i]) - new Date(t[i - 1])) / 86400000;
      expect(selisih).toBeGreaterThanOrEqual(117);
      expect(selisih).toBeLessThanOrEqual(121);
    }
    expect(polaTeks(r)).toBe('Setiap 4 bulan Hijriah sekali, tanggal 1 Hijriah');
  });
  it('rrule null (diurai ke daftar tanggal)', () => { expect(rrule(r)).toBeNull(); });
});
