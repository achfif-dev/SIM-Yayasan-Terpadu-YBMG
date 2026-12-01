import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { bolehTab, labelPeran, normPeran } from '../lib/peran';

describe('peran admin', () => {
  it('peran kosong/asing dianggap penuh (kompatibel dengan admin lama)', () => {
    expect(normPeran(undefined)).toBe('penuh');
    expect(normPeran('sembarang')).toBe('penuh');
    expect(normPeran('humas')).toBe('humas');
  });
  it('bendahara hanya kas, humas hanya konten, penuh & pemilik keduanya', () => {
    expect(bolehTab('kas', 'bendahara')).toBe(true);
    expect(bolehTab('konten', 'bendahara')).toBe(false);
    expect(bolehTab('kas', 'humas')).toBe(false);
    expect(bolehTab('konten', 'humas')).toBe(true);
    ['penuh', 'pemilik'].forEach((p) => { expect(bolehTab('kas', p)).toBe(true); expect(bolehTab('konten', p)).toBe(true); });
  });
  it('tab tanpa izin khusus terbuka untuk semua peran', () => {
    ['bendahara', 'humas', 'penuh', 'pemilik'].forEach((p) => expect(bolehTab(undefined, p)).toBe(true));
  });
  it('label dikenali', () => { expect(labelPeran('bendahara')).toMatch(/Bendahara/); });
  it('nama peran sama dengan yang diizinkan firestore.rules', () => {
    const rules = readFileSync(join(process.cwd(), 'firestore.rules'), 'utf8');
    expect(rules).toContain("in ['penuh', 'bendahara', 'humas']");
  });
});
