'use client';

import { Download, ExternalLink, FileText } from 'lucide-react';
import { pdfAman, urlUnduhPdf } from '../lib/pengumuman';

// Lampiran PDF pada pengumuman: Lihat (tab baru) dan Unduh (paksa unduh). Tidak tampil bila tak ada lampiran.
export default function LampiranPdf({ url, judul = '' }) {
  const lihat = pdfAman(url);
  if (!lihat) return null;
  const aksi = 'inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100';
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-red-100 bg-red-50/60 p-3">
      <FileText size={20} className="shrink-0 text-red-600" aria-hidden />
      <p className="min-w-0 flex-1 text-sm font-medium text-slate-700">Lampiran PDF{judul ? ` — ${judul}` : ''}</p>
      <a className={aksi} href={lihat} target="_blank" rel="noopener noreferrer"><ExternalLink size={13} /> Lihat</a>
      <a className={aksi} href={urlUnduhPdf(url)} rel="noopener noreferrer"><Download size={13} /> Unduh PDF</a>
    </div>
  );
}
