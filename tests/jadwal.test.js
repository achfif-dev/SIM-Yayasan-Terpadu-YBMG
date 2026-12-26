import { describe, it, expect } from 'vitest';
import { daftarNama, isJumat, jumatMendatang, kelompokProgram, susunGiliran, susunRawatib, validasiJumat, validasiRawatib } from '../lib/jadwal';

describe('jadwal Jumat', () => {
  it('hanya menerima hari Jumat yang sah', () => {
    expect(isJumat('2027-01-01')).toBe(true);
    expect(isJumat('2026-12-26')).toBe(false);
    expect(isJumat('')).toBe(false);
  });
  it('giliran berputar tiap 7 hari', () => {
    const r = susunGiliran({ mulai: '2027-01-01', pekan: 3, khatib: ['A', 'B'], imam: ['C'] });
    expect(r.map((x) => x.tanggal)).toEqual(['2027-01-01', '2027-01-08', '2027-01-15']);
    expect(r.map((x) => x.khatib)).toEqual(['A', 'B', 'A']);
    expect(r[2].muadzin).toBe('');
  });
  it('gelar berkoma tidak memecah nama', () => { expect(daftarNama('H. Ali, S.Ag\nUmar')).toEqual(['H. Ali, S.Ag', 'Umar']); });
  it('menolak tanggal ganda dan menyaring yang sudah lewat', () => {
    const d = [{ id: '1', tanggal: '2027-01-01' }, { id: '2', tanggal: '2026-12-18' }];
    expect(validasiJumat({ tanggal: '2027-01-01' }, d)).toMatch(/sudah ada/);
    expect(validasiJumat({ tanggal: '2027-01-01' }, d, '1')).toBe('');
    expect(jumatMendatang(d, '2026-12-26')).toHaveLength(1);
  });
});

describe('rawatib dan program', () => {
  const d = [{ id: '1', waktu: 'Subuh', imam: 'A', hari: ['1'] }];
  it('mendeteksi bentrok hari; hari kosong = setiap hari', () => {
    expect(validasiRawatib({ waktu: 'Subuh', imam: 'B', hari: [] }, d)).toMatch(/Bentrok/);
    expect(validasiRawatib({ waktu: 'Subuh', imam: 'B', hari: ['2'] }, d)).toBe('');
  });
  it('menyusun tabel per waktu dan hari', () => {
    const [m] = susunRawatib(d);
    expect(m.baris[0].sel[0].imam).toBe('A');
    expect(m.baris[0].sel[1].imam).toBe('');
  });
  it('mengelompokkan program yayasan lalu unit, menyembunyikan yang tidak tampil', () => {
    const g = kelompokProgram([{ judul: 'x', lembaga: 'TPQ' }, { judul: 'y' }, { judul: 'z', tampil: 'Tidak' }], [{ nama: 'TPQ', anak: true }]);
    expect(g.map((x) => x.nama)).toEqual(['Yayasan', 'TPQ']);
  });
});
