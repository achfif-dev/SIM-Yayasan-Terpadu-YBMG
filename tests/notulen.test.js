import { describe, it, expect } from 'vitest';
import { strukturBaru } from '../lib/kegiatan';
import { KOLEKSI, periksaBerkas } from '../lib/cadangan';
import {
  gabungRab, gabungStruktur, hadirDari, idKegiatanNotulen, kegiatanTerkaitDari, keputusanPanitia, keputusanUmum, lengkapiNotulen,
  notulenBaru, pesertaBaru, rencanaPenerapan, ringkasNotulen, ringkasTeks, teksNotulen, validasiNotulen, validasiPenerapan,
} from '../lib/notulen';

const baris = (seksi, jabatan, nama) => ({ id: `${seksi}-${jabatan}-${nama}`, seksi, jabatan, nama });
const final = (patch = {}) => ({ ...notulenBaru(), id: 'N1', judul: 'Rapat Maulid', tanggal: '2026-11-20', status: 'Final', ...patch });

describe('gabungStruktur', () => {
  it('mengisi baris kosong pada seksi+jabatan yang sama', () => {
    const lama = [baris('Pengurus Inti', 'Ketua Panitia', ''), baris('Pengurus Inti', 'Bendahara', '')];
    const { struktur, ringkas } = gabungStruktur(lama, [baris('Pengurus Inti', 'Ketua Panitia', 'Ust. Ahmad')]);
    expect(struktur).toHaveLength(2);
    expect(struktur[0].nama).toBe('Ust. Ahmad');
    expect(struktur[1].nama).toBe('');
    expect(ringkas.diisi).toHaveLength(1);
  });
  it('tidak pernah mengosongkan nama yang sudah ada dan mengabaikan baris kosong', () => {
    const lama = [baris('Pengurus Inti', 'Ketua Panitia', 'Pak Budi')];
    const { struktur } = gabungStruktur(lama, [baris('Pengurus Inti', 'Ketua Panitia', '  ')]);
    expect(struktur[0].nama).toBe('Pak Budi');
  });
  it('tidak menggandakan nama yang sama (tanpa peduli huruf besar/kecil)', () => {
    const lama = [baris('Seksi Acara', 'Anggota', 'Siti')];
    const { struktur, ringkas } = gabungStruktur(lama, [baris('seksi acara', 'anggota', ' SITI ')]);
    expect(struktur).toHaveLength(1);
    expect(ringkas.sama).toBe(1);
  });
  it('jabatan tunggal diganti dan dilaporkan, jabatan jamak ditambah', () => {
    const lama = [baris('Pengurus Inti', 'Bendahara', 'Pak Lama'), baris('Seksi Acara', 'Anggota', 'Ani')];
    const { struktur, ringkas } = gabungStruktur(lama, [baris('Pengurus Inti', 'Bendahara', 'Bu Baru'), baris('Seksi Acara', 'Anggota', 'Dedi')]);
    expect(struktur.find((r) => r.jabatan === 'Bendahara').nama).toBe('Bu Baru');
    expect(ringkas.diganti).toEqual([{ seksi: 'Pengurus Inti', jabatan: 'Bendahara', dari: 'Pak Lama', ke: 'Bu Baru' }]);
    expect(struktur.filter((r) => r.seksi === 'Seksi Acara')).toHaveLength(2);
    expect(ringkas.ditambah).toHaveLength(1);
  });
  it('dua anggota baru mengisi dua baris kosong berbeda, bukan menimpa baris yang sama', () => {
    const lama = [baris('Seksi Acara', 'Anggota', ''), baris('Seksi Acara', 'Anggota', '')];
    const { struktur } = gabungStruktur(lama, [baris('Seksi Acara', 'Anggota', 'A'), baris('Seksi Acara', 'Anggota', 'B')]);
    expect(struktur.map((r) => r.nama)).toEqual(['A', 'B']);
  });
  it('tidak mengubah array masukan', () => {
    const lama = [baris('X', 'Ketua', '')];
    gabungStruktur(lama, [baris('X', 'Ketua', 'Z')]);
    expect(lama[0].nama).toBe('');
  });
});

describe('gabungRab', () => {
  it('menimpa kategori yang sama, menambah yang baru, mempertahankan sisanya', () => {
    const { rab, ringkas } = gabungRab(
      [{ id: 'a', kategori: 'Konsumsi', jumlah: 1000 }, { id: 'b', kategori: 'Sewa', jumlah: 500 }],
      [{ kategori: ' konsumsi ', jumlah: '2500' }, { kategori: 'Publikasi & Dokumentasi', jumlah: 300 }, { kategori: '', jumlah: 99 }, { kategori: 'Nol', jumlah: 0 }],
    );
    expect(rab.find((r) => r.kategori === 'Konsumsi').jumlah).toBe(2500);
    expect(rab.find((r) => r.kategori === 'Sewa').jumlah).toBe(500);
    expect(rab).toHaveLength(3);
    expect(ringkas.diubah).toHaveLength(1);
    expect(ringkas.ditambah).toHaveLength(1);
  });
});

describe('validasi', () => {
  it('judul dan tanggal wajib', () => {
    expect(validasiNotulen({ ...notulenBaru(), judul: '' })).toMatch(/Judul/);
    expect(validasiNotulen({ ...notulenBaru(), judul: 'x', tanggal: '' })).toMatch(/Tanggal/);
    expect(validasiNotulen({ ...notulenBaru(), judul: 'x' })).toBe('');
  });
  it('batas jumlah menjaga ukuran dokumen', () => {
    const banyak = Array.from({ length: 101 }, () => pesertaBaru('a'));
    expect(validasiNotulen({ ...notulenBaru(), judul: 'x', peserta: banyak })).toMatch(/Peserta/);
  });
  it('penerapan hanya dari notulen Final dengan data cukup', () => {
    const k = keputusanPanitia('baru');
    expect(validasiPenerapan({ ...final(), status: 'Draf' }, k)).toMatch(/Finalkan/);
    expect(validasiPenerapan(final(), k)).toMatch(/Nama kegiatan/);
    k.kegiatan.nama = 'Maulid 2026';
    expect(validasiPenerapan(final(), k)).toBe('');
    const u = keputusanPanitia('ubah');
    expect(validasiPenerapan(final(), u)).toMatch(/Pilih kegiatan/);
    u.targetId = 'K1';
    expect(validasiPenerapan(final(), u)).toMatch(/Tidak ada nama/);
    u.struktur = [baris('Pengurus Inti', 'Bendahara', 'Bu Baru')];
    expect(validasiPenerapan(final(), u)).toBe('');
    expect(validasiPenerapan(final(), keputusanUmum())).toMatch(/Bukan/);
  });
});

describe('rencanaPenerapan', () => {
  it('kegiatan baru: kerangka bawaan terisi nama dari notulen, tidak publik', () => {
    const k = keputusanPanitia('baru');
    k.kegiatan = { nama: 'Maulid Nabi 2026', jenis: 'Maulid Nabi Muhammad SAW', tanggal: '2026-12-01', tanggalSelesai: '', lokasi: 'Masjid Agung' };
    k.struktur = k.struktur.map((r) => (r.jabatan === 'Ketua Panitia' ? { ...r, nama: 'H. Ali' } : r));
    k.rab = [{ id: 'r', kategori: 'Konsumsi', jumlah: '1500000' }];
    const r = rencanaPenerapan({ notulen: final(), keputusan: k, notulenId: 'N1' });
    expect(r.baru).toBe(true);
    expect(r.data.nama).toBe('Maulid Nabi 2026');
    expect(r.data.publik).toBe(false);
    expect(r.data.status).toBe('Persiapan');
    expect(r.data.struktur).toHaveLength(strukturBaru().length);
    expect(r.data.struktur.find((x) => x.jabatan === 'Ketua Panitia').nama).toBe('H. Ali');
    expect(r.data.rab).toEqual([{ id: r.data.rab[0].id, kategori: 'Konsumsi', jumlah: 1500000 }]);
    expect(r.data.notulenAsalId).toBe('N1');
    expect(r.data.rapatAsal).toContain('Rapat Maulid');
  });
  it('tidak membocorkan pembahasan/peserta/tindak lanjut ke dokumen kepanitiaan', () => {
    const n = final({ pembahasan: 'RAHASIA internal', peserta: [pesertaBaru('Rahasia Orang')], tindakLanjut: [{ id: 't', tugas: 'RAHASIA', pj: '', tenggat: '', selesai: false }] });
    const k = keputusanPanitia('baru');
    k.kegiatan.nama = 'X';
    const json = JSON.stringify(rencanaPenerapan({ notulen: n, keputusan: k, notulenId: 'N1' }).data);
    expect(json).not.toContain('RAHASIA');
  });
  it('perubahan susunan: menggabung ke kegiatan yang ada, info dasar tidak disentuh', () => {
    const ada = { id: 'K1', nama: 'Isra Miraj', tanggal: '2027-01-10', struktur: [baris('Pengurus Inti', 'Bendahara', 'Pak Lama')], rab: [{ id: 'a', kategori: 'Sewa', jumlah: 100 }] };
    const k = keputusanPanitia('ubah');
    k.targetId = 'K1';
    k.struktur = [baris('Pengurus Inti', 'Bendahara', 'Bu Baru')];
    const r = rencanaPenerapan({ notulen: final(), keputusan: k, kegiatanAda: ada, notulenId: 'N1' });
    expect(r.baru).toBe(false);
    expect(r.data.nama).toBeUndefined();
    expect(r.data.tanggal).toBeUndefined();
    expect(r.data.struktur[0].nama).toBe('Bu Baru');
    expect(r.data.rab).toHaveLength(1);
    expect(ringkasTeks(r.ringkas)).toContain('1 jabatan diganti');
  });
  it('menerapkan dua kali memberi hasil yang sama (idempoten)', () => {
    const k = keputusanPanitia('baru');
    k.kegiatan.nama = 'X';
    k.struktur = k.struktur.map((r) => (r.jabatan === 'Ketua Panitia' ? { ...r, nama: 'H. Ali' } : r));
    const pertama = rencanaPenerapan({ notulen: final(), keputusan: k, notulenId: 'N1' });
    const kedua = rencanaPenerapan({ notulen: final(), keputusan: k, kegiatanAda: pertama.data, notulenId: 'N1' });
    expect(kedua.data.struktur.map((r) => r.nama)).toEqual(pertama.data.struktur.map((r) => r.nama));
    expect(kedua.ringkas.struktur.ditambah).toHaveLength(0);
    expect(kedua.ringkas.struktur.diganti).toHaveLength(0);
  });
  it('ID kegiatan tetap per notulen+keputusan', () => {
    expect(idKegiatanNotulen('N1', 'abc')).toBe('n_N1_abc');
  });
});

describe('ringkasan & teks', () => {
  it('kegiatanTerkait menghimpun kegiatan induk, hasil penerapan, dan target perubahan tanpa duplikat', () => {
    const a = keputusanPanitia('baru'); a.diterapkan = { kegiatanId: 'K9' };
    const b = keputusanPanitia('ubah'); b.targetId = 'K2';
    const n = final({ kegiatanId: 'K2', keputusan: [a, b, keputusanUmum()] });
    expect(kegiatanTerkaitDari(n).sort()).toEqual(['K2', 'K9']);
  });
  it('hitungan ringkas', () => {
    const a = keputusanPanitia('baru'); a.diterapkan = { kegiatanId: 'K9' };
    const n = final({ keputusan: [a, keputusanPanitia('ubah'), keputusanUmum()], peserta: [pesertaBaru('A'), { ...pesertaBaru('B'), hadir: false }, pesertaBaru('')], tindakLanjut: [{ id: '1', tugas: 'x', selesai: true }, { id: '2', tugas: 'y', selesai: false }] });
    expect(ringkasNotulen(n)).toEqual({ keputusan: 3, panitia: 2, panitiaDiterapkan: 1, tindak: 2, tindakSelesai: 1, hadir: 1 });
    expect(hadirDari(n)).toHaveLength(1);
  });
  it('lengkapiNotulen aman untuk dokumen sebagian', () => {
    const n = lengkapiNotulen({ judul: 'x', peserta: null });
    expect(n.peserta).toEqual([]);
    expect(n.berikutnya).toEqual({ tanggal: '', jam: '', tempat: '' });
  });
  it('teks WhatsApp memuat hasil keputusan panitia', () => {
    const k = keputusanPanitia('baru');
    k.kegiatan.nama = 'Maulid 2026';
    k.struktur = k.struktur.map((r) => (r.jabatan === 'Ketua Panitia' ? { ...r, nama: 'H. Ali' } : r));
    const t = teksNotulen({ n: final({ keputusan: [k], tempat: 'Aula' }), yayasan: 'Yayasan Contoh' });
    expect(t).toContain('*NOTULEN RAPAT*');
    expect(t).toContain('Pembentukan panitia Maulid 2026');
    expect(t).toContain('Ketua Panitia H. Ali');
    expect(t).toContain('20 November 2026');
  });
});

describe('cadangan', () => {
  it('notulen ikut dicadangkan dan bisa dipulihkan', () => {
    expect(KOLEKSI.some((k) => k.id === 'notulen' && k.pulihkan)).toBe(true);
    const b = periksaBerkas({ versi: 1, aplikasi: 'sim-yayasan-terpadu', koleksi: { notulen: [{ id: 'a', data: { judul: 'x' } }] } });
    expect(b.ok).toBe(true);
  });
});
