'use client';

import { useEffect, useState } from 'react';
import { pasangKonfirmasi } from '../lib/konfirmasi';

// Dialog konfirmasi; dipakai lewat tanya() di lib/konfirmasi.js. Esc / klik latar = batal.
export default function KonfirmasiHost() {
  const [q, setQ] = useState(null);
  useEffect(() => pasangKonfirmasi((x) => setQ((lama) => { if (lama) lama.res(false); return x; })), []);
  const tutup = (jawab) => { if (q) q.res(jawab); setQ(null); };
  useEffect(() => {
    if (!q) return undefined;
    const kunci = (e) => { if (e.key === 'Escape') tutup(false); };
    window.addEventListener('keydown', kunci);
    return () => window.removeEventListener('keydown', kunci);
  }); // eslint-disable-line react-hooks/exhaustive-deps
  if (!q) return null;
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-4" onClick={() => tutup(false)}>
      <div role="alertdialog" aria-modal="true" className="w-full max-w-sm space-y-4 rounded-2xl bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <p className="whitespace-pre-line text-sm">{q.pesan}</p>
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-light" onClick={() => tutup(false)}>{q.batal}</button>
          <button type="button" className="btn" autoFocus onClick={() => tutup(true)}>{q.ya}</button>
        </div>
      </div>
    </div>
  );
}
