import { describe, it, expect } from 'vitest';
import { wordSurat, wordUndangan, pecahArab, MIME_DOCX } from '../lib/wordDoc';
import { suratBaru } from '../lib/surat';
import { undanganBaru } from '../lib/undangan';

const profil = { namaYayasan: 'Yayasan Bina Masyarakat Gemilang', statusHukum: 'SK AHU-123', alamat: 'Jl. Yayasan 1', telepon: '0311', email: 'y@x.id' };
// Berkas .docx = zip: nama berkas tersimpan polos di daftar zip, isi XML terkompresi → periksa lewat nama berkas dan ukuran
const bacaZip = async (blob) => {
  const b = Buffer.from(await blob.arrayBuffer());
  return { awal: b.subarray(0, 2).toString('latin1'), teks: b.toString('latin1') };
};

describe('unduh Word: surat', () => {
  const surat = (x) => ({ ...suratBaru(), perihal: 'Izin', nomor: '012/YBMG/SR/XI/2026', tanggalSurat: '2026-11-20', tempatSurat: 'Surabaya', ttd: [{ jabatan: 'Ketua', nama: 'Ahmad' }], tembusan: 'Arsip', ...x });

  it('menghasilkan berkas .docx yang sah (zip berisi word/document.xml) dengan nama berkas dari judul', async () => {
    const r = await wordSurat({ profil, s: surat({ judul: 'Izin Lokasi' }), logo: null });
    expect(r.nama).toBe('surat-izin-lokasi.docx');
    expect(r.blob.type).toBe(MIME_DOCX);
    const z = await bacaZip(r.blob);
    expect(z.awal).toBe('PK');
    expect(z.teks).toContain('word/document.xml');
  });

  it('semua ukuran kertas dan surat bertajuk / tanpa kop berhasil dibuat', async () => {
    for (const k of ['a4', 'f4', 'letter', 'legal']) {
      const r = await wordSurat({ profil, s: surat({ ukuranKertas: k }), logo: null });
      expect(r.blob.size, k).toBeGreaterThan(5000);
    }
    expect((await wordSurat({ profil, s: surat({ bentuk: 'judul', judulSurat: 'SURAT TUGAS', kopJenis: 'tanpa' }), logo: null })).blob.size).toBeGreaterThan(5000);
  });

  it('tulisan Arab, daftar, rincian, dan mengetahui tidak membuat pembuatan gagal', async () => {
    const s = surat({
      isi: [
        { id: 'a', tipe: 'paragraf', teks: 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ dan teks Latin' },
        { id: 'b', tipe: 'daftar', gaya: 'huruf', teks: 'Satu\nDua' },
        { id: 'c', tipe: 'rincian', baris: [{ id: '1', label: 'Tempat', nilai: '' }] },
      ],
      mengetahuiAktif: true, mengetahui: { jabatan: 'Ketua Yayasan', nama: 'KH. Fulan', asetId: '' },
    });
    expect((await wordSurat({ profil, s, logo: null })).blob.size).toBeGreaterThan(5000);
  });

  it('kop lembaga yang sudah tidak ada ditolak, bukan diam-diam memakai kop yayasan', async () => {
    await expect(wordSurat({ profil, s: surat({ kopJenis: 'lembaga', atasId: 'x', atasNama: 'Lama' }), lembaga: [], logo: null })).rejects.toThrow(/tidak ditemukan/);
  });
});

describe('unduh Word: undangan', () => {
  const dasar = { ...undanganBaru(), judul: 'Maulid', acara: 'Maulid Nabi', tanggal: '2026-12-01', jamMulai: '19:00', tempat: 'Masjid', ttd: [{ jabatan: 'Ketua', nama: 'Ahmad' }] };

  it('surat & kartu dalam semua ukuran kertas berhasil dibuat', async () => {
    for (const k of ['a4', 'f4', 'letter', 'legal']) expect((await wordUndangan({ profil, u: { ...dasar, format: 'surat', ukuranKertas: k }, logo: null })).blob.size, k).toBeGreaterThan(5000);
    for (const k of ['kartu-a5', 'kartu-a4']) expect((await wordUndangan({ profil, u: { ...dasar, format: 'kartu', ukuranKertas: k }, logo: null })).blob.size, k).toBeGreaterThan(5000);
  });

  it('daftar penerima = satu berkas, nama berkas memuat jumlah penerima', async () => {
    const r = await wordUndangan({ profil, u: { ...dasar, penerimaMode: 'daftar', penerimaDaftar: 'Bapak A\nIbu B\nBapak C' }, logo: null });
    expect(r.nama).toBe('undangan-maulid-nabi-3-penerima.docx');
  });
});

describe('pecahArab', () => {
  it('memisahkan potongan Arab dari Latin dan menjaga spasi di dalam potongan Arab', () => {
    expect(pecahArab('Bacaan: بسم الله dan Latin')).toEqual([
      { teks: 'Bacaan: ', arab: false }, { teks: 'بسم الله ', arab: true }, { teks: 'dan Latin', arab: false },
    ]);
    expect(pecahArab('')).toEqual([{ teks: '', arab: false }]);
    expect(pecahArab('Latin saja')).toEqual([{ teks: 'Latin saja', arab: false }]);
  });
});
