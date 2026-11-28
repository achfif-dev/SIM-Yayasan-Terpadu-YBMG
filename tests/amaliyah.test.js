import { describe, it, expect } from 'vitest';
import { KATEGORI_AMAL, kategoriDipakai, layak, pdfBaca, pdfUnduh, saring, urutkan } from '../lib/amaliyah';

const PDF = 'https://res.cloudinary.com/demo/image/upload/v1/amaliyah-dzikir/wirid.pdf';

describe('amaliyah & dzikir', () => {
  it('hanya dokumen dengan PDF Cloudinary https yang layak tampil', () => {
    expect(layak({ pdfUrl: PDF })).toBe(true);
    expect(layak({ pdfUrl: PDF, tampil: 'Tidak' })).toBe(false);
    expect(layak({ pdfUrl: 'http://res.cloudinary.com/demo/image/upload/a.pdf' })).toBe(false);
    expect(layak({ pdfUrl: 'https://contoh.com/a.pdf' })).toBe(false);
    expect(layak({})).toBe(false);
  });
  it('tautan baca apa adanya, tautan unduh memakai fl_attachment', () => {
    expect(pdfBaca({ pdfUrl: PDF })).toBe(PDF);
    expect(pdfUnduh({ pdfUrl: PDF })).toBe('https://res.cloudinary.com/demo/image/upload/fl_attachment/v1/amaliyah-dzikir/wirid.pdf');
    expect(pdfUnduh({ pdfUrl: 'javascript:alert(1)' })).toBe('');
  });
  it('urut: nomor urut dulu, lalu judul; urutan kosong dianggap 0', () => {
    const l = [{ judul: 'B', urutan: 2 }, { judul: 'C' }, { judul: 'A', urutan: 2 }, { judul: 'Z', urutan: '1' }];
    expect(urutkan(l).map((x) => x.judul)).toEqual(['C', 'Z', 'A', 'B']);
  });
  it('kategori dipakai mengikuti urutan baku; tak dikenal = Lainnya', () => {
    const l = [{ kategori: 'Doa' }, { kategori: 'Dzikir' }, { kategori: 'aneh' }, {}];
    expect(kategoriDipakai(l)).toEqual(['Dzikir', 'Doa', 'Lainnya']);
    expect(saring(l, 'Lainnya')).toHaveLength(2);
    expect(saring(l, 'Semua')).toHaveLength(4);
    expect(KATEGORI_AMAL).toContain('Amaliyah');
  });
});
