'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { doc, getDoc } from 'firebase/firestore';
import { ArrowLeft, Loader2, Pin } from 'lucide-react';
import { getDb } from '../lib/firebase';
import { optimizeUrl } from '../lib/cdn';
import { muatProfil } from '../lib/profil';
import { idAman, tglPengumuman } from '../lib/pengumuman';
import BagikanPengumuman from './BagikanPengumuman';
import LampiranPdf from './LampiranPdf';

// Halaman publik satu pengumuman (tujuan tautan bagikan): /pengumuman?id=<ID>
export default function PengumumanPublik() {
  const [a, setA] = useState(null);
  const [profil, setProfil] = useState({ namaYayasan: 'Yayasan' });
  const [status, setStatus] = useState('memuat'); // memuat | ok | tidak

  useEffect(() => {
    let hidup = true;
    (async () => {
      const id = idAman(new URLSearchParams(window.location.search).get('id'));
      try {
        const [pr, s] = await Promise.all([muatProfil(), id ? getDoc(doc(getDb(), 'announcements', id)) : null]);
        if (!hidup) return;
        setProfil(pr);
        if (!s || !s.exists()) { setStatus('tidak'); return; }
        setA({ id, ...s.data() });
        setStatus('ok');
      } catch (e) { if (hidup) setStatus('tidak'); }
    })();
    return () => { hidup = false; };
  }, []);

  if (status === 'memuat') return <div className="flex min-h-screen items-center justify-center"><Loader2 className="animate-spin text-brand-700" /></div>;
  if (status === 'tidak') {
    return (
      <div className="flex min-h-screen items-center justify-center p-6 text-center">
        <div>
          <h1 className="text-lg font-bold">Pengumuman tidak tersedia</h1>
          <p className="mt-1 text-sm text-slate-500">Tautan salah, atau pengumuman ini sudah dihapus.</p>
          <Link href="/#berita" className="btn mt-4">Lihat berita &amp; kegiatan</Link>
        </div>
      </div>
    );
  }

  const opsi = { namaYayasan: profil.namaYayasan, statusHukum: profil.statusHukum };
  return (
    <main className="mx-auto min-h-screen max-w-2xl px-4 py-8">
      <Link href="/#berita" className="inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:underline"><ArrowLeft size={15} /> Berita &amp; Kegiatan</Link>
      <article className="mt-4 overflow-hidden rounded-card border bg-white">
        {a.gambarUrl && <img src={optimizeUrl(a.gambarUrl, 1200)} alt="" className="max-h-96 w-full object-cover" />}
        <div className="p-6">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            {a.sematkan === 'Ya' && <span className="flex items-center gap-1 font-semibold text-amber-600"><Pin size={12} /> Penting</span>}
            <span className="rounded-full bg-brand-100 px-2.5 py-0.5 font-semibold text-brand-800">{a.lembaga || 'Umum'}</span>
            <span>{tglPengumuman(a.tanggal)}</span>
          </div>
          <h1 className="mt-2 text-2xl font-bold">{a.judul}</h1>
          <p className="mt-4 whitespace-pre-line break-words leading-relaxed text-slate-700">{a.isi}</p>
          <LampiranPdf url={a.lampiranPdfUrl} />
          <div className="mt-6 flex items-center justify-between gap-3 border-t pt-4">
            <p className="min-w-0 text-xs text-slate-500">{profil.namaYayasan}{profil.statusHukum ? ` · ${profil.statusHukum}` : ''}</p>
            <BagikanPengumuman pengumuman={a} opsi={opsi} />
          </div>
        </div>
      </article>
    </main>
  );
}
