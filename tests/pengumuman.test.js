import { describe, it, expect } from 'vitest';
import { fbPengumumanUrl, idAman, ringkas, teksPengumuman, tglPengumuman, urlPengumuman, waPengumumanUrl } from '../lib/pengumuman';

describe('bagikan pengumuman', () => {
  it('membuat tautan publik dengan ID yang dibersihkan', () => {
    expect(urlPengumuman('abc123', 'https://ybmg.vercel.app/')).toBe('https://ybmg.vercel.app/pengumuman?id=abc123');
    expect(idAman('a/b c?d')).toBe('abcd');
  });
  it('memformat tanggal Indonesia', () => {
    expect(tglPengumuman('2026-11-28')).toBe('28 November 2026');
    expect(tglPengumuman('')).toBe('');
  });
  it('meringkas di batas kata', () => {
    expect(ringkas('pendek', 50)).toBe('pendek');
    const r = ringkas('kata '.repeat(100), 50);
    expect(r.length).toBeLessThanOrEqual(51);
    expect(r.endsWith('…')).toBe(true);
  });
  it('teks WhatsApp memuat judul, info, isi, tautan, dan yayasan', () => {
    const t = teksPengumuman({ judul: 'Libur', tanggal: '2026-11-28', isi: 'Besok libur', sematkan: 'Ya' }, { namaYayasan: 'YBMG', link: 'https://x.id/pengumuman?id=1' });
    expect(t.startsWith('📌 *Libur*')).toBe(true);
    expect(t).toContain('28 November 2026 · Umum');
    expect(t).toContain('Selengkapnya: https://x.id/pengumuman?id=1');
    expect(t).toContain('— YBMG');
  });
  it('tautan WhatsApp & Facebook ter-encode', () => {
    expect(waPengumumanUrl('a b&c')).toBe('https://wa.me/?text=a%20b%26c');
    expect(fbPengumumanUrl('https://x.id/p?id=1')).toContain('u=https%3A%2F%2Fx.id%2Fp%3Fid%3D1');
  });
});
