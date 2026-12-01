import { describe, it, expect } from 'vitest';
import { bagiBatch } from '../lib/cadangan';

const w = (n) => Array.from({ length: n }, (_, i) => ({ i }));

describe('bagiBatch (pasangan transaksi+jejak tidak boleh terpisah)', () => {
  it('tidak memecah satu kelompok antar batch', () => {
    const hasil = bagiBatch([w(2), w(2), w(2)], 5);
    expect(hasil.map((b) => b.length)).toEqual([4, 2]);
  });
  it('tiap batch ≤ maks dan semua tulisan tetap ada', () => {
    const kel = Array.from({ length: 300 }, () => w(2));
    const hasil = bagiBatch(kel, 400);
    hasil.forEach((b) => expect(b.length).toBeLessThanOrEqual(400));
    expect(hasil.reduce((n, b) => n + b.length, 0)).toBe(600);
  });
  it('kosong → tidak ada batch', () => { expect(bagiBatch([], 400)).toEqual([]); });
});
