import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { FONT_ARAB, GAYA_ARAB, cariFontArab, urlFontArab } from '../lib/fontArab';
import { arahRtl, bersihArab, punyaArab, segmen, susunBaris, tandaiKata } from '../lib/arab';
import { suratBaru } from '../lib/surat';
import { undanganBaru } from '../lib/undangan';

const SALAM = 'اَلسَّلَامُ عَلَيْكُمْ وَرَحْمَةُ اللهِ وَبَرَكَاتُهُ';

describe('katalog font Arab', () => {
  it('Amiri adalah bawaan, id kosong/tidak dikenal jatuh ke Amiri', () => {
    expect(FONT_ARAB[0].id).toBe('amiri');
    expect(cariFontArab(undefined).id).toBe('amiri');
    expect(cariFontArab('xxx').id).toBe('amiri');
    expect(cariFontArab('kufi').id).toBe('kufi');
  });
  it('setiap font punya berkas Regular & Bold di public/fonts', () => {
    FONT_ARAB.forEach((f) => GAYA_ARAB.forEach((g) => {
      expect(() => readFileSync(join(process.cwd(), 'public', urlFontArab(f, g))), urlFontArab(f, g)).not.toThrow();
    }));
  });
  it('dokumen baru memakai Amiri', () => {
    expect(suratBaru().fontArab).toBe('amiri');
    expect(undanganBaru().fontArab).toBe('amiri');
  });
});

describe('deteksi & pemisahan teks Arab', () => {
  it('punyaArab', () => {
    expect(punyaArab(SALAM)).toBe(true);
    expect(punyaArab('Assalamu’alaikum')).toBe(false);
    expect(punyaArab(null)).toBe(false);
  });
  it('bersihArab mempertahankan Arab dan Latin-1, membuang aksara lain', () => {
    expect(bersihArab(`Nabi ﷺ ${SALAM} 你好`)).toBe(`Nabi ﷺ ${SALAM} `);
  });
  it('tanda baca Latin di tepi kata Arab dipisah dan menempel (rapat)', () => {
    const k = tandaiKata('Nabi ﷺ, kami (وَمَا');
    expect(k.map((x) => [x.t, x.arab, x.rapat])).toEqual([
      ['Nabi', false, false], ['ﷺ', true, false], [',', false, true], ['kami', false, false], ['(', false, false], ['وَمَا', true, true],
    ]);
  });
  it('tanda baca tunggal di antara dua kata Arab ikut Arab', () => {
    const k = tandaiKata('محمد - رسول');
    expect(k.every((x) => x.arab)).toBe(true);
  });
  it('arah dasar mengikuti kata bermakna pertama', () => {
    expect(arahRtl(tandaiKata(SALAM))).toBe(true);
    expect(arahRtl(tandaiKata(`Allah berfirman ${SALAM}`))).toBe(false);
    expect(arahRtl(tandaiKata(`(${SALAM}) Allah`))).toBe(true);
  });
  it('segmen menggabungkan kata sejenis dan menghormati rapat', () => {
    const s = segmen(tandaiKata('Nabi ﷺ, kami hadir'));
    expect(s.map((g) => [g.arab, g.teks, g.rapat])).toEqual([[false, 'Nabi', false], [true, 'ﷺ', false], [false, ', kami hadir', true]]);
  });
});

describe('susunBaris (pemenggalan baris)', () => {
  const ukur = { latin: (t) => t.length, arab: (t) => t.length * 2, spasi: 1 };
  it('memenggal pada batas lebar dan menghitung lebar segmen', () => {
    const baris = susunBaris(tandaiKata('aaa bbb ccc ddd'), 8, ukur);
    expect(baris.map((b) => b.segmen.map((g) => g.teks))).toEqual([['aaa bbb'], ['ccc ddd']]);
    expect(baris[0].w).toBe(7);
  });
  it('kata Arab diukur dengan ukuran Arab, jarak rapat = 0', () => {
    const [b] = susunBaris(tandaiKata('x ﷺ, y'), 100, ukur);
    expect(b.w).toBe(1 + (1 + 2) + (0 + 3)); // "x"(1) + celah+"ﷺ"(1+2) + segmen ", y"(3) menempel tanpa celah
  });
  it('kata tunggal yang lebih lebar dari baris tetap ditaruh (tidak hilang)', () => {
    expect(susunBaris(tandaiKata('panjangsekali'), 3, ukur)).toHaveLength(1);
  });
});

describe('PDF dengan teks Arab (canvas diganti tiruan)', () => {
  const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
  let dibuat = 0;
  const kanvas = () => { dibuat += 1; const ctx = { measureText: (t) => ({ width: t.length * 6 }), fillText() {} }; return { width: 0, height: 0, getContext: () => ctx, toDataURL: () => PNG }; };
  beforeAll(() => {
    vi.stubGlobal('window', globalThis);
    vi.stubGlobal('FontFace', class { async load() {} });
    vi.stubGlobal('document', { createElement: kanvas, fonts: { add() {} } });
    vi.stubGlobal('fetch', async (url) => { const b = readFileSync(join(process.cwd(), 'public', url)); return { ok: true, status: 200, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) }; });
  });
  afterAll(() => vi.unstubAllGlobals());
  const profil = { namaYayasan: 'Yayasan Bina', statusHukum: '', alamat: 'Jl. 1', telepon: '', email: '' };
  const hitungGambar = async (blob) => (Buffer.from(await blob.arrayBuffer()).toString('latin1').match(/\/Subtype \/Image/g) || []).length;

  it('surat dengan salam Arab menempelkan gambar; tanpa Arab tidak membuat canvas', async () => {
    const { pdfSurat } = await import('../lib/pdfdoc');
    const dasar = { ...suratBaru(), perihal: 'X', tanggalSurat: '2026-11-20', ttd: [{ jabatan: 'Ketua', nama: 'A' }] };
    dibuat = 0;
    const polos = await pdfSurat({ profil, s: { ...dasar, salamPembuka: 'Assalamu’alaikum' } });
    expect(dibuat).toBe(0);
    expect(await hitungGambar(polos.blob)).toBe(0);
    const arab = await pdfSurat({ profil, s: { ...dasar, salamPembuka: SALAM, salamPenutup: `Wassalam ${SALAM}`, pembuka: 'Nabi ﷺ, kami hadir.' } });
    expect(await hitungGambar(arab.blob)).toBeGreaterThanOrEqual(3);
  });

  it('undangan banyak penerima memakai ulang gambar yang sama (PDF tidak membengkak)', async () => {
    const { pdfUndangan } = await import('../lib/pdfdoc');
    const dasar = { ...undanganBaru(), judul: 'M', acara: 'Maulid', tanggal: '2026-12-01', salamPembuka: SALAM, penerimaMode: 'daftar' };
    const satu = await pdfUndangan({ profil, u: { ...dasar, penerimaDaftar: 'Budi' } });
    const lima = await pdfUndangan({ profil, u: { ...dasar, penerimaDaftar: 'A\nB\nC\nD\nE' } });
    expect(await hitungGambar(lima.blob)).toBe(await hitungGambar(satu.blob));
  });

  it('font Arab gagal dimuat → galat jelas', async () => {
    vi.resetModules();
    vi.stubGlobal('FontFace', class { async load() { throw new Error('404'); } });
    const { pdfSurat } = await import('../lib/pdfdoc');
    await expect(pdfSurat({ profil, s: { ...suratBaru(), perihal: 'X', salamPembuka: SALAM } })).rejects.toThrow(/Font Arab Amiri.*gagal dimuat/);
  });
});
