'use client';

import { useEffect, useState } from 'react';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { ExternalLink, Loader2 } from 'lucide-react';
import { getDb } from '../lib/firebase';
import { tglPanjang } from '../lib/kegiatan';

const WARNA = { Draf: 'bg-amber-100 text-amber-800', Final: 'bg-emerald-100 text-emerald-800' };

// Tab "Rapat" pada kegiatan: notulen yang terhubung (rapat panitia kegiatan ini, atau keputusan yang membentuk/mengubah panitianya).
// Isi pembahasan tidak ditampilkan di sini; buka notulennya di menu Notulen Rapat.
export default function KegiatanRapat({ k, onBukaNotulen }) {
  const [list, setList] = useState(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    let batal = false;
    getDocs(query(collection(getDb(), 'notulen'), where('kegiatanTerkait', 'array-contains', k.id)))
      .then((s) => { if (!batal) setList(s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => String(b.tanggal || '').localeCompare(String(a.tanggal || '')))); })
      .catch((e) => {
        if (batal) return;
        setList([]);
        setErr(e?.code === 'permission-denied' ? 'Akses ditolak. Aturan Firestore terbaru (firestore.rules, koleksi notulen) belum dipublikasikan di Firebase Console.' : `Gagal memuat: ${e.message}`);
      });
    return () => { batal = true; };
  }, [k.id]);

  if (list === null) return <div className="flex justify-center py-6"><Loader2 className="animate-spin text-brand-700" /></div>;
  return (
    <div className="space-y-4">
      <p className="rounded-xl bg-brand-50 p-4 text-sm text-brand-900">Rapat yang terhubung dengan kegiatan ini. Kepanitiaan dapat dibentuk atau diubah dari <b>keputusan rapat</b> di menu <b>Notulen Rapat</b>; notulen yang dipakai otomatis tampil di sini.</p>
      {err && <p className="rounded-xl bg-red-50 p-4 text-sm text-red-700">{err}</p>}
      {k.rapatAsal && <p className="rounded-xl bg-white p-4 text-sm shadow-sm">Kegiatan ini dibentuk dari notulen: <b>{k.rapatAsal}</b></p>}
      {!err && list.length === 0 && <p className="rounded-2xl bg-white p-6 text-center text-sm text-slate-500 shadow-sm">Belum ada notulen terkait.</p>}
      <div className="space-y-3">
        {list.map((x) => (
          <div key={x.id} className="flex flex-wrap items-center gap-3 rounded-2xl bg-white p-4 shadow-sm">
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-2 font-semibold">{x.judul}<span className={`rounded-full px-2 py-0.5 text-xs ${WARNA[x.status] || WARNA.Draf}`}>{x.status || 'Draf'}</span></p>
              <p className="text-sm text-slate-500">{[x.jenis, tglPanjang(x.tanggal), x.tempat].filter(Boolean).join(' · ')}</p>
            </div>
            <button type="button" className="btn-light" onClick={() => onBukaNotulen(x.id)}><ExternalLink size={14} /> Buka notulen</button>
          </div>
        ))}
      </div>
    </div>
  );
}
