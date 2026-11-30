'use client';

import { AlertTriangle } from 'lucide-react';
import { BATAS_MARGIN, KUNCI_MARGIN, MODE_MARGIN, manualMarginAwal, marginDokumen, modeMargin, peringatanMargin } from '../lib/ukuranSurat';

const SISI = [['kiri', 'Kiri'], ['kanan', 'Kanan'], ['atas', 'Atas'], ['bawah', 'Bawah']];
const daftar = (sisi) => { const [a, b] = BATAS_MARGIN[sisi]; const o = []; for (let x = a; x <= b; x += 2.5) o.push(x); return o; };

// Margin halaman surat/undangan A4: Otomatis (ketentuan ANRI) / Manual (mm) / Sederhana (rata 20 mm).
export default function PilihMargin({ d, set }) {
  const mode = modeMargin(d);
  const m = marginDokumen(d);
  const ganti = (v) => {
    const patch = { marginMode: v };
    if (v === 'manual') Object.entries(manualMarginAwal()).forEach(([k, n]) => { if (d[k] === undefined || d[k] === '' || !Number.isFinite(Number(d[k]))) patch[k] = n; });
    set(patch);
  };
  return (
    <div className="space-y-3 rounded-xl border p-3 sm:col-span-2">
      <div>
        <label className="mb-1 block text-sm font-medium">Margin halaman</label>
        <select className="inp" value={mode} onChange={(e) => ganti(e.target.value)}>{MODE_MARGIN.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
      </div>
      {mode === 'manual' && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {SISI.map(([s, l]) => (
            <div key={s}>
              <label className="mb-1 block text-sm font-medium">{l} (mm)</label>
              <select className="inp" value={m[s]} onChange={(e) => set({ [KUNCI_MARGIN[s]]: Number(e.target.value) })}>
                {daftar(s).map((n) => <option key={n} value={n}>{String(n).replace('.', ',')}</option>)}
              </select>
            </div>
          ))}
        </div>
      )}
      <p className="text-xs text-slate-500">
        {mode === 'anri' ? 'Kiri 3 cm, kanan 2 cm, atas 2 cm, bawah 2,5 cm (Peraturan ANRI No. 5/2021 Pasal 78). Ruang tulis lebih sempit daripada margin lama, jadi surat panjang bisa bertambah satu halaman.'
          : mode === 'manual' ? 'Margin pilihan Anda. Ketentuan: kiri min. 30, kanan min. 20, bawah min. 25 mm.'
            : 'Margin lama: sama di semua sisi (surat 20 mm, undangan 18 mm). Tidak berlaku untuk kartu A5.'}
      </p>
      {peringatanMargin(d).map((w) => <p key={w} className="flex items-start gap-2 text-xs text-amber-800"><AlertTriangle size={14} className="mt-0.5 shrink-0" /> {w}</p>)}
    </div>
  );
}
