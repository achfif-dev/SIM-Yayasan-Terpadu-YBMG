import { describe, it, expect } from 'vitest';
import { KERTAS_KARTU, KERTAS_SURAT, daftarKertas, kertasAwal, kertasDokumen, peringatanKertas, ringkasKertas } from '../lib/kertas';
import { suratBaru } from '../lib/surat';
import { undanganBaru } from '../lib/undangan';

describe('ukuran kertas surat & undangan', () => {
  it('dokumen lama tanpa isian = A4 (surat) / A5 mendatar (kartu), sama seperti sebelum fitur ini', () => {
    expect(kertasDokumen({}).formatPdf).toEqual({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    expect(kertasDokumen({}, { kartu: true }).formatPdf).toEqual({ orientation: 'landscape', unit: 'mm', format: 'a5' });
  });

  it('dokumen baru memakai A4', () => {
    expect(suratBaru().ukuranKertas).toBe('a4');
    expect(undanganBaru().ukuranKertas).toBe('a4');
  });

  it('F4 = 215 × 330 mm; Letter & Legal memakai nama kertas jsPDF', () => {
    const f4 = kertasDokumen({ ukuranKertas: 'f4' });
    expect([f4.lebar, f4.tinggi]).toEqual([215, 330]);
    expect(f4.formatPdf.format).toEqual([215, 330]);
    expect(kertasDokumen({ ukuranKertas: 'letter' }).formatPdf.format).toBe('letter');
    expect(kertasDokumen({ ukuranKertas: 'legal' }).formatPdf.format).toBe('legal');
  });

  it('kartu selalu mendatar: lebar halaman = sisi panjang', () => {
    const a5 = kertasDokumen({ ukuranKertas: 'kartu-a5' }, { kartu: true });
    expect([a5.lebar, a5.tinggi, a5.orientasi]).toEqual([210, 148, 'landscape']);
    const a4 = kertasDokumen({ ukuranKertas: 'kartu-a4' }, { kartu: true });
    expect([a4.lebar, a4.tinggi]).toEqual([297, 210]);
    expect(a4.formatPdf).toEqual({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  });

  it('id sisa dari bentuk lain atau tidak dikenal jatuh ke ukuran awal bentuknya (surat ⇄ kartu)', () => {
    expect(kertasDokumen({ ukuranKertas: 'kartu-a4' }).id).toBe('a4'); // pernah kartu, kini surat
    expect(kertasDokumen({ ukuranKertas: 'f4' }, { kartu: true }).id).toBe('kartu-a5'); // pernah surat F4, kini kartu
    expect(kertasDokumen({ ukuranKertas: 'xyz' }).id).toBe('a4');
    expect(kertasAwal(false)).toBe('a4');
    expect(kertasAwal(true)).toBe('kartu-a5');
  });

  it('daftar pilihan per bentuk dan peringatan', () => {
    expect(daftarKertas(false)).toBe(KERTAS_SURAT);
    expect(daftarKertas(true)).toBe(KERTAS_KARTU);
    expect(KERTAS_SURAT.map((k) => k.id)).toEqual(['a4', 'f4', 'letter', 'legal']);
    expect(peringatanKertas({})).toEqual([]);
    expect(peringatanKertas({ ukuranKertas: 'f4' }).join('')).toMatch(/F4/);
    expect(peringatanKertas({ ukuranKertas: 'kartu-a5' }, { kartu: true })).toEqual([]);
    expect(peringatanKertas({ ukuranKertas: 'kartu-a4' }, { kartu: true }).length).toBe(1);
    expect(ringkasKertas({ ukuranKertas: 'legal' })).toMatch(/Legal/);
  });
});
