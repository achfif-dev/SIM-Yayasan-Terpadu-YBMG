'use client';

import { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { collection, getDocs, limit, query } from 'firebase/firestore';
import { BookOpen, Download, FileText, Loader2 } from 'lucide-react';
import { getDb } from '../lib/firebase';
import { CACHE_TTL, cached, useInView } from '../lib/hemat';
import { AMAL_LIMIT, kategoriDari, kategoriDipakai, layak, pdfBaca, pdfUnduh, saring, urutkan } from '../lib/amaliyah';

// Pembaca PDF (+ pdf.js) baru diunduh saat pengunjung menekan "Baca"
const PdfPembaca = dynamic(() => import('./PdfPembaca'), { ssr: false });

// Bagian beranda "Amaliyah dan Dzikir": daftar PDF dari koleksi `amaliyah`. Dimuat hanya saat bagian ini mendekati layar,
// di-cache 10 menit di browser (hemat kuota baca Firestore), dan berkasnya dilayani Cloudinary (bukan Vercel/Firebase).
export default function AmaliyahDzikir() {
  const sentinel = useRef(null);
  const near = useInView(sentinel);
  const [daftar, setDaftar] = useState([]);
  const [status, setStatus] = useState('muat'); // muat | siap | gagal
  const [kat, setKat] = useState('Semua');
  const [baca, setBaca] = useState(null);
  const [ulang, setUlang] = useState(0);

  useEffect(() => {
    if (!near) return undefined;
    let alive = true;
    (async () => {
      try {
        const rows = await cached('amaliyah-v1', CACHE_TTL, async () => {
          const s = await getDocs(query(collection(getDb(), 'amaliyah'), limit(AMAL_LIMIT)));
          return s.docs.map((d) => ({ id: d.id, ...d.data() }));
        });
        if (!alive) return;
        setDaftar(urutkan(rows.filter(layak)));
        setStatus('siap');
      } catch (e) {
        console.error('Gagal memuat Amaliyah & Dzikir:', e);
        if (alive) setStatus('gagal');
      }
    })();
    return () => { alive = false; };
  }, [near, ulang]);

  const kategori = kategoriDipakai(daftar);
  const tampil = saring(daftar, kat);
  const chip = (aktif) => `rounded-full border px-3 py-1 text-sm font-medium ${aktif ? 'border-brand-700 bg-brand-700 text-white' : 'border-slate-300 bg-white hover:bg-slate-100'}`;

  return (
    <section id="amaliyah" ref={sentinel} className="bg-white px-4 py-16">
      <div className="mx-auto max-w-content">
        <h2 className="flex items-center justify-center gap-2 text-2xl font-bold"><BookOpen /> Amaliyah dan Dzikir</h2>
        <p className="mx-auto mt-2 max-w-xl text-center text-sm text-slate-500">Baca langsung di sini atau unduh untuk dibaca kapan saja.</p>

        {status === 'muat' && <p className="mt-8 flex items-center justify-center gap-2 text-sm text-slate-500"><Loader2 size={14} className="animate-spin" /> Memuat…</p>}
        {status === 'gagal' && (
          <div className="mt-8 text-center text-sm text-red-700">
            <p>Gagal memuat daftar dokumen.</p>
            <button className="btn-light mt-2" onClick={() => { setStatus('muat'); setUlang((n) => n + 1); }}>Coba lagi</button>
          </div>
        )}
        {status === 'siap' && daftar.length === 0 && <p className="mt-8 text-center text-sm text-slate-500">Belum ada dokumen.</p>}

        {status === 'siap' && daftar.length > 0 && (
          <>
            {kategori.length > 1 && (
              <div className="mt-6 flex flex-wrap justify-center gap-2">
                {['Semua', ...kategori].map((k) => <button key={k} type="button" className={chip(kat === k)} onClick={() => setKat(k)}>{k}</button>)}
              </div>
            )}
            <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {tampil.map((d) => (
                <div key={d.id} className="flex flex-col rounded-card border bg-slate-50 p-5">
                  <div className="flex items-start gap-3">
                    <FileText size={22} className="mt-0.5 shrink-0 text-red-600" aria-hidden />
                    <div className="min-w-0">
                      <p className="font-bold text-slate-800">{d.judul}</p>
                      <span className="mt-1 inline-block rounded-full bg-brand-100 px-2.5 py-0.5 text-xs font-semibold text-brand-800">{kategoriDari(d)}</span>
                    </div>
                  </div>
                  {d.keterangan && <p className="mt-3 whitespace-pre-line text-sm text-slate-600">{d.keterangan}</p>}
                  <div className="mt-4 flex flex-wrap gap-2 pt-1">
                    <button type="button" className="btn !px-3 !py-1.5" onClick={() => setBaca(d)}><BookOpen size={14} /> Baca</button>
                    <a className="btn-light !px-3 !py-1.5" href={pdfUnduh(d)} rel="noopener noreferrer"><Download size={14} /> Unduh PDF</a>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
      {baca && <PdfPembaca url={pdfBaca(baca)} judul={baca.judul} unduhUrl={pdfUnduh(baca)} onClose={() => setBaca(null)} />}
    </section>
  );
}
