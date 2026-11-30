import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { BAGIAN_UKURAN, MARGIN_ANRI, OTOMATIS, jepit, manualAwal, marginDokumen, modeMargin, modeUkuran, peringatanMargin, peringatanUkuran, ringkasUkuran, ukuranDokumen, ukuranKopInfo } from '../lib/ukuranSurat';
import { KOP, cariLembaga, dataKop, kopHilang, validasiUndangan } from '../lib/undangan';
import { tanya, pasangKonfirmasi } from '../lib/konfirmasi';
import { suratBaru } from '../lib/surat';
import { undanganBaru } from '../lib/undangan';
import { pdfSurat, pdfUndangan } from '../lib/pdfdoc';

describe('ukuran huruf per bagian', () => {
  it('dokumen lama tanpa ukuranMode dibaca "lama" dan hasilnya sama dengan perilaku sebelumnya', () => {
    expect(modeUkuran({})).toBe('lama');
    const u = ukuranDokumen({ ukuranHuruf: 'sedang', fontSurat: 'times' });
    expect(u).toMatchObject({ mode: 'lama', isi: 11.6, kop: 14, kopInfo: 8.5, ttd: 10, skalaLabel: 1 });
    expect(u.judul).toBeCloseTo(14.1, 5);
    expect(u.tembusan).toBeCloseTo(10.1, 5);
    expect(ukuranDokumen({ ukuranHuruf: 'besar', fontSurat: 'bawaan' }).isi).toBe(11.5);
    expect(ukuranDokumen({ ukuranHuruf: 'aneh' }).isi).toBe(10.5); // tidak dikenal → sedang
  });

  it('dokumen baru otomatis: isi 12 pt sebenarnya (tanpa pengali skala font) di semua font', () => {
    expect(suratBaru().ukuranMode).toBe('otomatis');
    expect(undanganBaru().ukuranMode).toBe('otomatis');
    ['bawaan', 'times', 'calibri', 'cambria', 'verdana', 'courier'].forEach((f) => {
      expect(ukuranDokumen({ ukuranMode: 'otomatis', fontSurat: f })).toMatchObject({ isi: 12, judul: 12, kop: 14, kopInfo: 10, ttd: 12, tembusan: 11 });
    });
  });

  it('manual memakai angka pilihan, dijepit ke rentang, dan kop info ikut proporsional', () => {
    const u = ukuranDokumen({ ukuranMode: 'manual', ukuranIsi: 11, ukuranJudul: 14, ukuranKop: 16, ukuranTtd: 11, ukuranTembusan: 9 });
    expect(u).toMatchObject({ mode: 'manual', isi: 11, judul: 14, kop: 16, ttd: 11, tembusan: 9, kopInfo: ukuranKopInfo(16) });
    expect(ukuranKopInfo(14)).toBe(10);
    expect(jepit('isi', 99)).toBe(16);
    expect(jepit('isi', 1)).toBe(9);
    expect(jepit('isi', 'abc')).toBe(OTOMATIS.isi);
    expect(jepit('isi', undefined)).toBe(12);
    // manual tetapi isian kosong → jatuh ke ukuran otomatis, bukan NaN
    expect(ukuranDokumen({ ukuranMode: 'manual' })).toMatchObject({ isi: 12, kop: 14, ttd: 12 });
  });

  it('mode tidak dikenal → otomatis; awal manual = ukuran otomatis', () => {
    expect(modeUkuran({ ukuranMode: 'xyz' })).toBe('otomatis');
    expect(ukuranDokumen({ ukuranMode: 'xyz' }).isi).toBe(12);
    expect(manualAwal()).toEqual({ ukuranIsi: 12, ukuranJudul: 12, ukuranKop: 14, ukuranTtd: 12, ukuranTembusan: 11 });
    BAGIAN_UKURAN.forEach((b) => expect(b.daftar).toContain(OTOMATIS[b.id]));
  });

  it('peringatan: isi kecil & kop lebih kecil dari isi; otomatis tidak ada peringatan', () => {
    expect(peringatanUkuran({ ukuranMode: 'otomatis' })).toEqual([]);
    expect(peringatanUkuran({ ukuranHuruf: 'sedang', fontSurat: 'bawaan' }).length).toBe(1); // 10,5 pt
    expect(peringatanUkuran({ ukuranMode: 'manual', ukuranIsi: 10, ukuranKop: 12 }).join(' ')).toMatch(/12 pt/);
    expect(peringatanUkuran({ ukuranMode: 'manual', ukuranIsi: 14, ukuranKop: 12 }).join(' ')).toMatch(/kop/i);
    expect(ringkasUkuran({ ukuranMode: 'otomatis' })).toBe('Isi 12 pt · Judul 12 pt · Kop 14/10 pt · Penandatangan 12 pt · Tembusan 11 pt');
  });
});

// Ukuran sungguhan di PDF: jsPDF menulis "<ukuran> Tf" pada tiap run teks. Bahan: font bawaan (tanpa unduhan berkas).
describe('PDF memakai ukuran per bagian', () => {
  const asli = globalThis.fetch;
  beforeAll(() => { globalThis.fetch = async (url) => { const b = readFileSync(join(process.cwd(), 'public', url)); return { ok: true, status: 200, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) }; }; });
  afterAll(() => { globalThis.fetch = asli; });
  const profil = { namaYayasan: 'Yayasan Bina Masyarakat Gemilang', statusHukum: 'SK AHU-123', alamat: 'Jl. Yayasan 1', telepon: '0311', email: 'y@x.id' };
  const ukuranDipakai = async (blob) => {
    const raw = Buffer.from(await blob.arrayBuffer()).toString('latin1');
    return new Set([...raw.matchAll(/\/F\d+ ([\d.]+) Tf/g)].map((m) => Number(m[1])));
  };
  const surat = (x) => ({ ...suratBaru(), perihal: 'Izin', tanggalSurat: '2026-11-20', tempatSurat: 'Surabaya', fontSurat: 'bawaan', tembusan: 'Arsip', ttd: [{ jabatan: 'Ketua', nama: 'Ahmad' }], ...x });

  it('otomatis: 14 (nama kop), 10 (alamat kop), 12 (isi & penandatangan), 11 (tembusan)', async () => {
    const pakai = await ukuranDipakai((await pdfSurat({ profil, s: surat({}) })).blob);
    [14, 10, 12, 11].forEach((n) => expect(pakai.has(n), `ukuran ${n}`).toBe(true));
    expect(pakai.has(8.5)).toBe(false); // ukuran kop lama tidak muncul
  });

  it('manual: tiap bagian mengikuti pilihan', async () => {
    const pakai = await ukuranDipakai((await pdfSurat({ profil, s: surat({ ukuranMode: 'manual', ukuranIsi: 13, ukuranKop: 18, ukuranTtd: 9, ukuranTembusan: 8 }) })).blob);
    [18, 13, 9, 8].forEach((n) => expect(pakai.has(n), `ukuran ${n}`).toBe(true));
    expect(pakai.has(12)).toBe(false);
  });

  it('dokumen lama (tanpa ukuranMode) tetap tercetak dengan ukuran lama: kop 14/8,5, penandatangan 10', async () => {
    const lama = surat({});
    delete lama.ukuranMode;
    const pakai = await ukuranDipakai((await pdfSurat({ profil, s: lama })).blob);
    [14, 8.5, 10, 10.5, 9].forEach((n) => expect(pakai.has(n), `ukuran ${n}`).toBe(true));
    expect(pakai.has(12)).toBe(false);
  });

  it('undangan surat A4 mengikuti otomatis; kartu A5 otomatis tetap ukuran kartu', async () => {
    const dasar = { ...undanganBaru(), judul: 'Maulid', acara: 'Maulid Nabi', tanggal: '2026-12-01', jamMulai: '19:00', tempat: 'Masjid', fontSurat: 'bawaan' };
    const a4 = await ukuranDipakai((await pdfUndangan({ profil, u: { ...dasar, format: 'surat' } })).blob);
    expect(a4.has(12) && a4.has(14) && a4.has(10)).toBe(true);
    const kartu = await ukuranDipakai((await pdfUndangan({ profil, u: { ...dasar, format: 'kartu' } })).blob);
    expect(kartu.has(17)).toBe(true); // judul kartu "UNDANGAN"
    expect(Math.max(...[...kartu].filter((n) => n < 17))).toBeLessThanOrEqual(13.5);
  });
});

describe('margin halaman', () => {
  it('dokumen lama = margin lama (null); baru = ketentuan ANRI; manual dijepit ke rentang', () => {
    expect(modeMargin({})).toBe('lama');
    expect(marginDokumen({})).toBeNull();
    expect(suratBaru().marginMode).toBe('anri');
    expect(undanganBaru().marginMode).toBe('anri');
    expect(marginDokumen({ marginMode: 'anri' })).toEqual({ kiri: 30, kanan: 20, atas: 20, bawah: 25 });
    expect(marginDokumen({ marginMode: 'manual', marginKiri: 99, marginKanan: 2, marginAtas: 'x' })).toEqual({ kiri: 45, kanan: 10, atas: MARGIN_ANRI.atas, bawah: MARGIN_ANRI.bawah });
    expect(peringatanMargin({}).length).toBe(1);
    expect(peringatanMargin({ marginMode: 'anri' })).toEqual([]);
    expect(peringatanMargin({ marginMode: 'manual', marginKiri: 20 }).join('')).toMatch(/kiri/);
  });
});

describe('kop undangan: unit & pencocokan lewat ID', () => {
  const lembaga = [{ id: 'a', namaLembaga: 'Masjid Al-Hikmah' }, { id: 'b', namaLembaga: 'TPQ Al-Hikmah', indukId: 'a' }];
  const profil = { namaYayasan: 'Yayasan X' };
  it('KOP memuat unit; unit dicari di daftar lembaga dan hilang bila tidak ditemukan', () => {
    expect(KOP.map(([v]) => v)).toContain('unit');
    expect(dataKop(profil, { kopJenis: 'unit', atasId: 'b' }, lembaga).namaYayasan).toBe('TPQ Al-Hikmah');
    expect(kopHilang({ kopJenis: 'unit', atasId: 'zzz', atasNama: 'Lama' }, lembaga)).toBe(true);
  });
  it('ganti nama lembaga tidak merusak undangan yang menyimpan ID', () => {
    const diganti = [{ id: 'a', namaLembaga: 'Masjid Jami' }];
    expect(cariLembaga({ atasId: 'a', atasNama: 'Masjid Al-Hikmah' }, diganti)?.namaLembaga).toBe('Masjid Jami');
    expect(kopHilang({ kopJenis: 'lembaga', atasId: 'a', atasNama: 'Masjid Al-Hikmah' }, diganti)).toBe(false);
  });
  it('validasi: unit wajib dipilih', () => {
    expect(validasiUndangan({ ...undanganBaru(), acara: 'A', tanggal: '2026-12-01', kopJenis: 'unit' })).toMatch(/unit/);
  });
});

describe('konfirmasi di halaman', () => {
  it('tanya() menunggu jawaban dari host; tanpa host dan tanpa window → false', async () => {
    expect(await tanya('?')).toBe(false);
    const lepas = pasangKonfirmasi((x) => x.res(true));
    expect(await tanya('?')).toBe(true);
    lepas();
    expect(await tanya('?')).toBe(false);
  });
});
