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

import { pdfAman, urlUnduhPdf } from '../lib/pengumuman';
describe('lampiran pdf', () => {
  const u = 'https://res.cloudinary.com/ybmg/image/upload/v1/pengumuman-pdf/a.pdf';
  it('hanya menerima URL Cloudinary https', () => {
    expect(pdfAman(u)).toBe(u);
    expect(pdfAman('http://res.cloudinary.com/x/image/upload/a.pdf')).toBe('');
    expect(pdfAman('javascript:alert(1)')).toBe('');
    expect(pdfAman('https://evil.com/a.pdf')).toBe('');
  });
  it('membuat tautan unduh dengan fl_attachment (tidak ganda)', () => {
    expect(urlUnduhPdf(u)).toBe('https://res.cloudinary.com/ybmg/image/upload/fl_attachment/v1/pengumuman-pdf/a.pdf');
    expect(urlUnduhPdf(urlUnduhPdf(u))).toBe(urlUnduhPdf(u));
  });
  it('teks WhatsApp memuat lampiran', () => {
    expect(teksPengumuman({ judul: 'X', lampiranPdfUrl: u }, {})).toContain('fl_attachment');
  });
});

import { gambarBagikanUrl } from '../lib/cdn';
import { teksWA } from '../lib/kalender';
describe('bagikan kegiatan dengan foto', () => {
  const u = 'https://res.cloudinary.com/ybmg/image/upload/v1/kegiatan/a.png';
  it('URL gambar bagikan: hanya https, Cloudinary jadi JPG ringan', () => {
    expect(gambarBagikanUrl(u)).toBe('https://res.cloudinary.com/ybmg/image/upload/f_jpg,q_auto,w_1200/v1/kegiatan/a.png');
    expect(gambarBagikanUrl('data:image/webp;base64,AAAA')).toBe('');
    expect(gambarBagikanUrl('https://contoh.id/a.jpg')).toBe('https://contoh.id/a.jpg');
  });
  it('teks WhatsApp kegiatan memuat tautan foto bila ada', () => {
    const t = teksWA({ judul: 'Kajian', tanggal: '2026-12-01', gambarUrl: u }, { namaYayasan: 'YBMG' });
    expect(t).toContain('Foto/brosur: https://res.cloudinary.com/ybmg/image/upload/f_jpg');
    expect(teksWA({ judul: 'Kajian', tanggal: '2026-12-01' }, { namaYayasan: 'YBMG' })).not.toContain('Foto/brosur');
  });
});
