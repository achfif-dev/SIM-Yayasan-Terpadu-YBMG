import { beforeEach, describe, expect, it } from 'vitest';
import { aturGudang, aturLingkup, bacaDraf, hapusDraf, hapusSemuaDraf, sidik, simpanDraf, tabDariHash, tanpaMeta } from '../lib/draf';

const gudangTiruan = () => {
  const m = new Map();
  return { get length() { return m.size; }, key: (i) => [...m.keys()][i] ?? null, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: (k) => { m.delete(k); } };
};

describe('draf isian admin', () => {
  let g;
  beforeEach(() => { g = gudangTiruan(); aturGudang(g); aturLingkup('uid1'); });

  it('menyimpan dan membaca kembali', () => {
    expect(simpanDraf('profil', { form: { nama: 'A' } })).toBe(true);
    expect(bacaDraf('profil')).toEqual({ form: { nama: 'A' } });
  });
  it('null bila tidak ada, dan hapus berfungsi', () => {
    expect(bacaDraf('x')).toBeNull();
    simpanDraf('x', 1); hapusDraf('x');
    expect(bacaDraf('x')).toBeNull();
  });
  it('terpisah per akun', () => {
    simpanDraf('k', { a: 1 });
    aturLingkup('uid2');
    expect(bacaDraf('k')).toBeNull();
  });
  it('draf basi (>12 jam) dibuang', () => {
    simpanDraf('k', 1);
    const kunci = g.key(0);
    const j = JSON.parse(g.getItem(kunci)); j.t -= 13 * 3600 * 1000; g.setItem(kunci, JSON.stringify(j));
    expect(bacaDraf('k')).toBeNull();
    expect(g.getItem(kunci)).toBeNull();
  });
  it('menolak draf terlalu besar tanpa error', () => {
    expect(simpanDraf('besar', 'x'.repeat(1600000))).toBe(false);
    expect(bacaDraf('besar')).toBeNull();
  });
  it('JSON rusak dianggap tidak ada', () => {
    simpanDraf('k', 1); g.setItem(g.key(0), '{bukan json');
    expect(bacaDraf('k')).toBeNull();
  });
  it('hapusSemuaDraf membuang semua draf & tab, tidak menyentuh kunci lain', () => {
    simpanDraf('a', 1); aturLingkup('uid2'); simpanDraf('b', 2);
    g.setItem('ybmg_admin_tab', 'kas'); g.setItem('ybmg_cache_x', '1');
    hapusSemuaDraf();
    expect(g.getItem('ybmg_admin_tab')).toBeNull();
    expect(g.getItem('ybmg_cache_x')).toBe('1');
    expect(bacaDraf('b')).toBeNull();
  });
  it('tanpa sessionStorage: tidak error', () => {
    aturGudang(null);
    expect(() => bacaDraf('x')).not.toThrow();
  });
});

describe('sidik & tanpaMeta', () => {
  it('urutan kunci tidak memengaruhi', () => {
    expect(sidik({ a: 1, b: { c: 2, d: [1, { x: 1, y: 2 }] } })).toBe(sidik({ b: { d: [1, { y: 2, x: 1 }], c: 2 }, a: 1 }));
    expect(sidik({ a: 1 })).not.toBe(sidik({ a: 2 }));
  });
  it('tanpaMeta membuang metadata server', () => {
    expect(tanpaMeta({ id: 'i', createdAt: 1, createdBy: 'a', updatedAt: 2, updatedBy: 'b', judul: 'J' })).toEqual({ judul: 'J' });
  });
});

describe('tab dari hash', () => {
  const valid = ['profil', 'kas'];
  it('menerima tab yang dikenal', () => { expect(tabDariHash('#kas', valid)).toBe('kas'); });
  it('menolak yang tidak dikenal / kosong', () => {
    expect(tabDariHash('#hack', valid)).toBeNull();
    expect(tabDariHash('', valid)).toBeNull();
  });
});
