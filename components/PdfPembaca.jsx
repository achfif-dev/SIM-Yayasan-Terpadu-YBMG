'use client';

import { useEffect, useRef, useState } from 'react';
import { Download, ExternalLink, Loader2, Minus, Plus, X } from 'lucide-react';

// Pembaca PDF di dalam halaman (layar penuh), supaya pengunjung HP bisa membaca langsung tanpa mengunduh.
// Memakai pdf.js yang dimuat dari cdnjs HANYA saat pembaca dibuka (tidak membebani beranda maupun kuota Vercel).
// Halaman digambar satu per satu ke <canvas> dan hanya yang dekat layar; halaman yang jauh dilepas dari memori.
const VER = '3.11.174';
const BASE = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${VER}`;
const ZOOM = [1, 1.25, 1.5, 2, 2.5];

let janji = null;
function muatPdfJs() {
  if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
  if (!janji) {
    janji = new Promise((ok, gagal) => {
      const s = document.createElement('script');
      s.src = `${BASE}/pdf.min.js`;
      s.async = true;
      s.onload = () => {
        if (!window.pdfjsLib) { janji = null; gagal(new Error('pdf.js tidak tersedia')); return; }
        window.pdfjsLib.GlobalWorkerOptions.workerSrc = `${BASE}/pdf.worker.min.js`;
        ok(window.pdfjsLib);
      };
      s.onerror = () => { janji = null; s.remove(); gagal(new Error('Gagal memuat pembaca PDF')); };
      document.head.appendChild(s);
    });
  }
  return janji;
}

function Halaman({ pdf, no, lebar, rasio, akar }) {
  const box = useRef(null);
  const [dekat, setDekat] = useState(no <= 2);

  useEffect(() => {
    const el = box.current;
    if (!el || typeof IntersectionObserver === 'undefined') return undefined;
    const io = new IntersectionObserver(([e]) => setDekat(e.isIntersecting), { root: akar.current, rootMargin: '1200px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [akar]);

  return (
    <div ref={box} className="mb-3 bg-white shadow" style={{ width: lebar, minHeight: Math.round(lebar * rasio) }}>
      {/* key=lebar: kanvas baru tiap ukuran berubah (hindari dua render() di kanvas yang sama) */}
      {dekat && <Kanvas key={lebar} pdf={pdf} no={no} lebar={lebar} />}
    </div>
  );
}

function Kanvas({ pdf, no, lebar }) {
  const cv = useRef(null);
  useEffect(() => {
    let batal = false;
    let tugas = null;
    (async () => {
      try {
        const page = await pdf.getPage(no);
        if (batal || !cv.current) return;
        const v1 = page.getViewport({ scale: 1 });
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const vp = page.getViewport({ scale: (lebar / v1.width) * dpr });
        const c = cv.current;
        c.width = Math.floor(vp.width);
        c.height = Math.floor(vp.height);
        c.style.width = `${Math.floor(vp.width / dpr)}px`;
        c.style.height = `${Math.floor(vp.height / dpr)}px`;
        tugas = page.render({ canvasContext: c.getContext('2d'), viewport: vp });
        await tugas.promise;
      } catch (e) { /* dibatalkan (pembaca ditutup / digulir menjauh): abaikan */ }
    })();
    return () => { batal = true; if (tugas) tugas.cancel(); };
  }, [pdf, no, lebar]);
  return <canvas ref={cv} className="block" />;
}

export default function PdfPembaca({ url, judul = '', unduhUrl = '', onClose }) {
  const area = useRef(null);
  const [status, setStatus] = useState('muat'); // muat | siap | gagal
  const [pdf, setPdf] = useState(null);
  const [rasio, setRasio] = useState(1.41);
  const [zi, setZi] = useState(0);
  const [dasar, setDasar] = useState(0);

  // Kunci scroll halaman di belakang + tutup dengan Esc
  useEffect(() => {
    const lama = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const h = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', h);
    return () => { document.body.style.overflow = lama; window.removeEventListener('keydown', h); };
  }, [onClose]);

  // Lebar dasar halaman = lebar area baca (maks. 900 px), ikut berubah saat HP diputar
  useEffect(() => {
    const ukur = () => { if (area.current) setDasar(Math.max(200, Math.min(900, area.current.clientWidth - 16))); };
    ukur();
    window.addEventListener('resize', ukur);
    return () => window.removeEventListener('resize', ukur);
  }, []);

  useEffect(() => {
    let batal = false;
    let doc = null;
    (async () => {
      try {
        const lib = await muatPdfJs();
        // isEvalSupported:false menutup CVE-2024-4367 (eksekusi JS lewat font PDF berbahaya) pada pdf.js 3.x yang dipakai di sini
        doc = await lib.getDocument({ url, isEvalSupported: false }).promise;
        if (batal) { doc.destroy(); return; }
        const p1 = await doc.getPage(1);
        const v = p1.getViewport({ scale: 1 });
        if (batal) return;
        setRasio(v.height / v.width);
        setPdf(doc);
        setStatus('siap');
      } catch (e) { if (!batal) setStatus('gagal'); }
    })();
    return () => { batal = true; if (doc) doc.destroy(); };
  }, [url]);

  const lebar = Math.round(dasar * ZOOM[zi]);
  const tombol = 'inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40';

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-slate-700" role="dialog" aria-modal="true" aria-label={judul || 'Pembaca PDF'}>
      <div className="flex items-center gap-2 bg-white px-3 py-2 shadow">
        <p className="min-w-0 flex-1 truncate text-sm font-bold text-slate-800">{judul || 'Dokumen'}</p>
        <button type="button" className={tombol} onClick={() => setZi((n) => Math.max(0, n - 1))} disabled={zi === 0} aria-label="Perkecil"><Minus size={14} /></button>
        <button type="button" className={tombol} onClick={() => setZi((n) => Math.min(ZOOM.length - 1, n + 1))} disabled={zi === ZOOM.length - 1} aria-label="Perbesar"><Plus size={14} /></button>
        {unduhUrl && <a className={`${tombol} hidden sm:inline-flex`} href={unduhUrl} rel="noopener noreferrer"><Download size={14} /> Unduh</a>}
        <button type="button" className={tombol} onClick={onClose} aria-label="Tutup"><X size={14} /></button>
      </div>
      <div ref={area} className="flex-1 overflow-auto px-2 py-3">
        {status === 'muat' && <p className="flex items-center justify-center gap-2 py-16 text-sm text-white"><Loader2 size={16} className="animate-spin" /> Memuat dokumen…</p>}
        {status === 'gagal' && (
          <div className="mx-auto max-w-sm rounded-xl bg-white p-5 text-center text-sm">
            <p className="font-semibold text-slate-800">Dokumen tidak bisa ditampilkan di sini.</p>
            <p className="mt-1 text-slate-500">Buka di tab baru atau unduh untuk membacanya.</p>
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              <a className={tombol} href={url} target="_blank" rel="noopener noreferrer"><ExternalLink size={14} /> Buka di tab baru</a>
              {unduhUrl && <a className={tombol} href={unduhUrl} rel="noopener noreferrer"><Download size={14} /> Unduh</a>}
            </div>
          </div>
        )}
        {status === 'siap' && pdf && lebar > 0 && (
          <div className="flex w-max min-w-full flex-col items-center">
            {Array.from({ length: pdf.numPages }, (_, i) => <Halaman key={i + 1} pdf={pdf} no={i + 1} lebar={lebar} rasio={rasio} akar={area} />)}
          </div>
        )}
      </div>
    </div>
  );
}
