import { describe, it, expect } from 'vitest';
import { daftarNama, isJumat, jumatMendatang, kelompokProgram, lembagaDariProgram, perluSinkron, rencanaMigrasi, siklusDari, susunGiliran, susunRawatib, validasiJumat, validasiRawatib } from '../lib/jadwal';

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

describe('keterkaitan program', () => {
  const p = [{ id: 'p1', lembaga: 'TPQ' }];
  it('kegiatan terhubung mengikuti lembaga program', () => {
    expect(lembagaDariProgram({ programId: 'p1' }, p)).toEqual({ lembaga: 'TPQ' });
    expect(lembagaDariProgram({ programId: '' }, p)).toEqual({});
    expect(perluSinkron(p, [{ id: 'a', programId: 'p1', lembaga: '' }, { id: 'b', programId: 'p1', lembaga: 'TPQ' }, { id: 'c' }]))
      .toEqual([{ id: 'a', lembaga: 'TPQ' }]);
  });
});

describe('migrasi dari rutin', () => {
  it('siklus mengikuti frekuensi', () => {
    expect(['mingguan', 'bulanan_3', 'hijriah_bulanan', 'hijriah_tahunan'].map(siklusDari)).toEqual(['Mingguan', 'Bulanan', 'Bulanan', 'Tahunan']);
  });
  it('menggabungkan rutin bernama sama, menautkan kegiatan cocok, dan aman diulang', () => {
    const rutin = [{ id: 'r1', judul: 'Tahlil', frekuensi: 'mingguan' }, { id: 'r2', judul: ' tahlil ', frekuensi: 'mingguan' }];
    const events = [{ id: 'e1', judul: 'Tahlil' }, { id: 'e2', judul: 'Lain' }];
    const [g, ...sisa] = rencanaMigrasi([], rutin, events);
    expect(sisa).toHaveLength(0);
    expect(g).toMatchObject({ programId: '', siklus: 'Mingguan', rutinIds: ['r1', 'r2'], eventIds: ['e1'] });
    const p = [{ id: 'p', judul: 'Tahlil', siklus: 'Mingguan' }];
    const tertautSemua = (l) => l.map((x) => ({ ...x, programId: 'p' }));
    expect(rencanaMigrasi(p, tertautSemua(rutin), tertautSemua(events.slice(0, 1)))).toEqual([]);
  });
  it('mengisi siklus program lama dari rutin yang terhubung', () => {
    const [g] = rencanaMigrasi([{ id: 'p', judul: 'Haul' }], [{ id: 'r', judul: 'Haul Akbar', programId: 'p', frekuensi: 'hijriah_tahunan' }]);
    expect(g).toMatchObject({ programId: 'p', siklus: 'Tahunan', isiSiklus: true });
  });
});
