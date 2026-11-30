'use client';

import { AlertTriangle } from 'lucide-react';
import { BAGIAN_UKURAN, MODE_UKURAN, OTOMATIS, manualAwal, modeUkuran, peringatanUkuran, ringkasUkuran } from '../lib/ukuranSurat';
import { UKURAN_HURUF } from '../lib/surat';

// Pilihan ukuran huruf untuk Surat & Undangan: Otomatis (ketentuan persuratan) / Manual per bagian / Sederhana (Kecil-Sedang-Besar).
// `d` = dokumen yang sedang disunting, `set(patch)` = pengubahnya, `kartu` = undangan berbentuk kartu A5.
export default function PilihUkuranHuruf({ d, set, kartu = false }) {
  const mode = modeUkuran(d);
  const ganti = (m) => {
    const patch = { ukuranMode: m };
    // Berpindah ke manual: mulai dari ukuran otomatis (hanya bagian yang belum pernah diisi) agar tampilan tidak melompat
    if (m === 'manual') Object.entries(manualAwal()).forEach(([k, v]) => { if (!Number.isFinite(Number(d[k])) || d[k] === '' || d[k] === undefined) patch[k] = v; });
    set(patch);
  };
  const peringatan = peringatanUkuran(d);
  return (
    <div className="space-y-3 rounded-xl border p-3 sm:col-span-2">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-sm font-medium">Ukuran huruf</label>
          <select className="inp" value={mode} onChange={(e) => ganti(e.target.value)}>{MODE_UKURAN.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        </div>
        {mode === 'lama' && (
          <div>
            <label className="mb-1 block text-sm font-medium">Ukuran isi</label>
            <select className="inp" value={d.ukuranHuruf || 'sedang'} onChange={(e) => set({ ukuranHuruf: e.target.value })}>{UKURAN_HURUF.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          </div>
        )}
      </div>

      {mode === 'manual' && (
        <div className="grid gap-3 sm:grid-cols-3">
          {BAGIAN_UKURAN.map((b) => (
            <div key={b.id}>
              <label className="mb-1 block text-sm font-medium">{b.label} (pt)</label>
              <select className="inp" value={Number.isFinite(Number(d[b.kunci])) && d[b.kunci] !== '' && d[b.kunci] !== undefined ? Number(d[b.kunci]) : OTOMATIS[b.id]} onChange={(e) => set({ [b.kunci]: Number(e.target.value) })}>
                {b.daftar.map((n) => <option key={n} value={n}>{String(n).replace('.', ',')}{n === OTOMATIS[b.id] ? ' (lazim)' : ''}</option>)}
              </select>
              <p className="mt-1 text-xs text-slate-500">{b.bantuan}</p>
            </div>
          ))}
        </div>
      )}

      <p className="text-xs text-slate-500">
        {mode === 'otomatis' && 'Ukuran mengikuti ketentuan persuratan: isi 12 pt (Peraturan ANRI No. 5/2021 Pasal 76), nama kop 14 pt, alamat kop 10 pt, penandatangan 12 pt, tembusan 11 pt. Angka ini ukuran sebenarnya, tidak dikalikan skala font.'}
        {mode === 'manual' && 'Setiap bagian memakai angka pt yang dipilih. Angka ini ukuran sebenarnya, tidak dikalikan skala font.'}
        {mode === 'lama' && 'Mode lama: ukuran isi saja (Kecil 9,5 / Sedang 10,5 / Besar 11,5 pt, disesuaikan skala font). Kop, penandatangan, dan tembusan memakai ukuran tetap. Pilih Otomatis agar sesuai ketentuan.'}
        {kartu && ' Kartu A5 bukan surat dinas: pada mode Otomatis, kartu tetap memakai ukuran kartu (isi ≤ 10 pt) agar muat satu halaman; pilih Manual untuk mengatur sendiri.'}
      </p>
      <p className="text-xs font-medium text-slate-700">Dipakai: {ringkasUkuran(d)}</p>
      {peringatan.map((w) => <p key={w} className="flex items-start gap-2 text-xs text-amber-800"><AlertTriangle size={14} className="mt-0.5 shrink-0" /> {w}</p>)}
    </div>
  );
}
