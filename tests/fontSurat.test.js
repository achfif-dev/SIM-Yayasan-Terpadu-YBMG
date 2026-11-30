import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { FONT_SURAT, GAYA_FONT, cariFont, ukuranFont, urlFont } from '../lib/fontSurat';
import { suratBaru } from '../lib/surat';
import { undanganBaru } from '../lib/undangan';
import { pdfSurat, pdfUndangan } from '../lib/pdfdoc';

const PUBLIK = join(process.cwd(), 'public');
const profil = { namaYayasan: 'Yayasan Bina Masyarakat Gemilang', statusHukum: 'SK AHU-123', alamat: 'Jl. Yayasan 1', telepon: '0311', email: 'y@x.id' };
const teksBlob = async (blob) => Buffer.from(await blob.arrayBuffer()).toString('latin1');

describe('katalog font', () => {
  it('id unik dan font tertanam punya keempat gaya berkasnya di public/fonts', () => {
    expect(new Set(FONT_SURAT.map((f) => f.id)).size).toBe(FONT_SURAT.length);
    FONT_SURAT.filter((f) => f.tanam).forEach((f) => {
      GAYA_FONT.forEach(([, akhiran]) => expect(existsSync(join(PUBLIK, urlFont(f, akhiran))), urlFont(f, akhiran)).toBe(true));
    });
  });
  it('id kosong / tidak dikenal jatuh ke font bawaan (surat lama tidak berubah)', () => {
    expect(cariFont(undefined).id).toBe('bawaan');
    expect(cariFont('comic-sans').id).toBe('bawaan');
    expect(cariFont('times').id).toBe('times');
  });
  it('ukuranFont mengalikan skala dan membulatkan 0,1', () => {
    expect(ukuranFont(10.5, 'bawaan')).toBe(10.5);
    expect(ukuranFont(10.5, 'times')).toBe(11.6);
    expect(ukuranFont(10.5, 'verdana')).toBe(10);
  });
  it('dokumen baru memakai Times New Roman dan Amiri', () => {
    expect(suratBaru().fontSurat).toBe('times');
    expect(suratBaru().fontArab).toBe('amiri');
    expect(undanganBaru().fontSurat).toBe('times');
    expect(undanganBaru().fontArab).toBe('amiri');
  });
});

describe('PDF surat & undangan dengan font pilihan', () => {
  const asli = globalThis.fetch;
  let gagal = false;
  beforeAll(() => {
    globalThis.fetch = async (url) => {
      if (gagal) return { ok: false, status: 404 };
      const b = readFileSync(join(PUBLIK, url));
      return { ok: true, status: 200, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) };
    };
  });
  afterAll(() => { globalThis.fetch = asli; });

  const surat = (fontSurat) => ({ ...suratBaru(), perihal: 'Permohonan izin', tanggalSurat: '2026-11-20', tempatSurat: 'Surabaya', fontSurat, ttd: [{ jabatan: 'Ketua', nama: 'Ahmad' }] });

  it.each(FONT_SURAT.filter((f) => f.tanam))('surat memuat font $label di dalam PDF', async (f) => {
    const { blob } = await pdfSurat({ profil, s: surat(f.id) });
    const raw = await teksBlob(blob);
    expect(raw.startsWith('%PDF')).toBe(true);
    expect(raw).toContain('ybmg-' + f.id); // nama keluarga yang kita daftarkan ikut tertulis di objek font
    expect(blob.size).toBeGreaterThan(20000); // ada berkas TTF yang ikut tertanam
  });

  it('font bawaan tidak mengunduh berkas apa pun', async () => {
    let dipanggil = 0;
    const f0 = globalThis.fetch;
    globalThis.fetch = async (...a) => { dipanggil += 1; return f0(...a); };
    const { blob } = await pdfSurat({ profil, s: surat('bawaan') });
    globalThis.fetch = f0;
    expect(dipanggil).toBe(0);
    expect(blob.size).toBeLessThan(20000);
  });

  it('undangan surat dan kartu dengan Times New Roman, beberapa penerima', async () => {
    const dasar = { ...undanganBaru(), judul: 'Maulid', acara: 'Maulid Nabi', tanggal: '2026-12-01', jamMulai: '19:00', tempat: 'Masjid', fontSurat: 'times', penerimaMode: 'daftar', penerimaDaftar: 'Budi\nSiti' };
    for (const format of ['surat', 'kartu']) {
      const { blob } = await pdfUndangan({ profil, u: { ...dasar, format } });
      const raw = await teksBlob(blob);
      expect(raw).toContain('ybmg-times');
      expect((raw.match(/\/Type \/Page\b/g) || []).length).toBe(2);
    }
  });

  it('font gagal dimuat → galat jelas, bukan PDF dengan font yang salah', async () => {
    vi.resetModules(); // cache berkas font di dalam modul dikosongkan, jadi fetch benar-benar dipanggil lagi
    const { pdfSurat: baru } = await import('../lib/pdfdoc');
    gagal = true;
    await expect(baru({ profil, s: surat('calibri') })).rejects.toThrow(/Font Calibri gagal dimuat \(HTTP 404\)/);
    gagal = false;
    // setelah gagal, percobaan berikutnya (koneksi pulih) harus berhasil: promise gagal tidak boleh tersangkut di cache
    const { blob } = await baru({ profil, s: surat('calibri') });
    expect(blob.size).toBeGreaterThan(20000);
  });
});
