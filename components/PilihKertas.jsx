'use client';

import { AlertTriangle } from 'lucide-react';
import { daftarKertas, kertasDokumen, peringatanKertas } from '../lib/kertas';

// Ukuran kertas surat/undangan (dipakai PDF dan Word sekaligus). `kartu` = undangan berbentuk kartu (kertas mendatar).
// Dokumen lama tanpa isian `ukuranKertas` tampil sebagai A4 (surat) / A5 (kartu) — ukuran yang selalu dipakai sebelum pilihan ini ada.
export default function PilihKertas({ d, set, kartu = false }) {
  const k = kertasDokumen(d, { kartu });
  return (
    <div className="space-y-2 rounded-xl border p-3 sm:col-span-2">
      <div>
        <label className="mb-1 block text-sm font-medium">Ukuran kertas</label>
        <select className="inp" value={k.id} onChange={(e) => set({ ukuranKertas: e.target.value })}>
          {daftarKertas(kartu).map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
        </select>
      </div>
      <p className="text-xs text-slate-500">
        {kartu
          ? 'Kartu dicetak mendatar (landscape). Berlaku untuk PDF maupun Word.'
          : 'Berlaku untuk PDF maupun Word. Margin dan ukuran huruf tidak berubah; hanya halamannya yang lebih panjang atau lebar, sehingga isi bisa jatuh di halaman yang berbeda.'}
      </p>
      {peringatanKertas(d, { kartu }).map((w) => <p key={w} className="flex items-start gap-2 text-xs text-amber-800"><AlertTriangle size={14} className="mt-0.5 shrink-0" /> {w}</p>)}
    </div>
  );
}
