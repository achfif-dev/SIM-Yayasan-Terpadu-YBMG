import { describe, it, expect } from 'vitest';
import { bandingkanRingkasan, hitungRingkasan, ringkasLogRingkasan } from '../lib/ringkasan';

const trx = [
  { tanggal: '2026-11-01', tipe: 'masuk', kategoriUnit: 'Sosial', jumlah: 100000 },
  { tanggal: '2026-11-02', tipe: 'keluar', kategoriUnit: 'Sosial', jumlah: 25000 },
  { tanggal: '2026-11-03', tipe: 'masuk', kategoriUnit: 'Keagamaan', jumlah: 50000 },
];

describe('verifikasi ringkasan kas', () => {
  it('cocok bila ringkasan dibangun dari transaksi yang sama', () => {
    expect(bandingkanRingkasan(hitungRingkasan(trx), trx)).toEqual([]);
  });
  it('mendeteksi angka yang diubah manual', () => {
    const r = hitungRingkasan(trx);
    r.total.Sosial.masuk += 1;
    const sel = bandingkanRingkasan(r, trx);
    expect(sel).toHaveLength(1);
    expect(sel[0]).toMatchObject({ bidang: 'Sosial', jenis: 'masuk', tercatat: 100001, seharusnya: 100000 });
  });
  it('mendeteksi jumlah transaksi yang tak sinkron dan ringkasan kosong', () => {
    const r = hitungRingkasan(trx); r.jumlah = 99;
    expect(bandingkanRingkasan(r, trx).some((x) => x.jenis === 'jumlah transaksi')).toBe(true);
    expect(bandingkanRingkasan(null, trx).length).toBeGreaterThan(0);
  });
  it('bentuk log ringkasan datar (teks) agar terbaca di Riwayat', () => {
    const l = ringkasLogRingkasan(hitungRingkasan(trx));
    expect(l.jumlah).toBe(3);
    expect(l.Sosial).toBe('masuk 100000 · keluar 25000');
    Object.values(l).forEach((v) => expect(typeof v === 'string' || typeof v === 'number').toBe(true));
  });
});
