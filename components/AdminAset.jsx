'use client';

import { useEffect, useMemo, useState } from 'react';
import { collection, getDocs } from 'firebase/firestore';
import { Loader2, Pencil, Save, ShieldAlert, Trash2, Upload } from 'lucide-react';
import { getDb } from '../lib/firebase';
import { bacaFoto, daftarAset, hapusAset, olahAset, simpanAset, ubahAset } from '../lib/aset';
import { JENIS_ASET } from '../lib/ttd';
import { tanya } from '../lib/konfirmasi';
import { sidik } from '../lib/draf';
import { useDraf, useDrafAwal } from '../lib/useDraf';

const PAPAN = { backgroundImage: 'linear-gradient(45deg,#e5e7eb 25%,transparent 25%),linear-gradient(-45deg,#e5e7eb 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#e5e7eb 75%),linear-gradient(-45deg,transparent 75%,#e5e7eb 75%)', backgroundSize: '16px 16px', backgroundPosition: '0 0,0 8px,8px -8px,-8px 0', backgroundColor: '#fff' };
const KOSONG = { jenis: 'Tanda tangan', label: '', nama: '', jabatan: '', lembaga: '' };

export default function AdminAset({ isOwner }) {
  const [list, setList] = useState(null);
  const [lembaga, setLembaga] = useState([]);
  // Isian teks (label, nama, jabatan, lembaga) bertahan saat refresh. Foto yang dipilih tidak bisa disimpan: pilih ulang setelah refresh.
  const draf = useDrafAwal('aset');
  const [f, setF] = useState(() => ({ ...KOSONG, ...(draf?.f || {}) }));
  useDraf('aset', { f }, sidik(f) !== sidik(KOSONG));
  const [foto, setFoto] = useState(null); // { w, h, px }
  const [hapusLatar, setHapusLatar] = useState(true);
  const [ambang, setAmbang] = useState(200);
  const [prev, setPrev] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');

  const muat = async (paksa = false) => {
    try { setList(await daftarAset(paksa)); setErr(''); } catch (e) { setList([]); setErr(e?.code === 'permission-denied' ? 'Akses ditolak. Publikasikan firestore.rules terbaru di Firebase Console (aturan aset_dokumen).' : `Gagal memuat: ${e.message}`); }
  };
  useEffect(() => {
    muat();
    getDocs(collection(getDb(), 'institutions')).then((s) => setLembaga(s.docs.map((d) => d.data().namaLembaga).filter(Boolean).sort())).catch(() => {});
  }, []);

  // pratinjau hidup saat slider digeser (ditunda sebentar agar HP tidak tersendat)
  useEffect(() => {
    if (!foto) { setPrev(null); return undefined; }
    const t = setTimeout(() => { try { setPrev(olahAset(foto, { hapusLatar, ambang })); setErr(''); } catch (e) { setPrev(null); setErr(e.message); } }, 120);
    return () => clearTimeout(t);
  }, [foto, hapusLatar, ambang]);

  const pilih = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setMsg('');
    try { setFoto(await bacaFoto(file)); } catch (er) { setErr(er.message); }
  };

  const simpan = async () => {
    if (!f.label.trim()) { setErr('Beri nama/label agar mudah dipilih saat membuat PDF.'); return; }
    if (!prev) { setErr('Pilih foto terlebih dahulu.'); return; }
    setBusy(true);
    setErr('');
    try {
      await simpanAset({ ...f, data: prev.data, w: prev.w, h: prev.h });
      setF(KOSONG);
      setFoto(null);
      setMsg('Tersimpan ✓');
      await muat(true);
    } catch (er) { setErr(er?.code === 'permission-denied' ? 'Hanya pemilik yang boleh menambah/menghapus tanda tangan & stempel.' : `Gagal menyimpan: ${er.message}`); }
    setBusy(false);
  };

  const hapus = async (a) => {
    if (!(await tanya(`Hapus "${a.label}"? PDF berikutnya tidak akan memakainya lagi.`, { ya: 'Hapus' }))) return;
    try { await hapusAset(a.id); await muat(true); } catch (er) { setErr(er?.code === 'permission-denied' ? 'Hanya pemilik yang boleh menghapus.' : er.message); }
  };
  const ganti = async (a) => {
    const baru = window.prompt('Nama baru:', a.label);
    if (!baru || !baru.trim() || baru.trim() === a.label) return;
    try { await ubahAset(a.id, { label: baru.trim() }); await muat(true); } catch (er) { setErr(er?.code === 'permission-denied' ? 'Hanya pemilik yang boleh mengubah.' : er.message); }
  };

  const bagian = useMemo(() => JENIS_ASET.map((j) => [j, (list || []).filter((a) => a.jenis === j)]), [list]);

  return (
    <div className="space-y-5">
      <div className="flex gap-3 rounded-xl bg-amber-50 p-4 text-sm text-amber-900">
        <ShieldAlert size={18} className="mt-0.5 flex-none" />
        <p>Tanda tangan dan stempel yang bocor bisa dipalsukan. Karena itu gambarnya disimpan di koleksi khusus yang <b>hanya bisa dibaca admin</b> dan <b>hanya bisa diubah pemilik</b> (bukan di Cloudinary dan bukan di pengaturan publik), serta <b>tidak ikut file cadangan</b>. Pakai hanya untuk dokumen yang memang sudah disetujui penandatangannya.</p>
      </div>
      {err && <p className="rounded-xl bg-red-50 p-4 text-sm text-red-700">{err}</p>}

      {isOwner ? (
        <div className="space-y-4 rounded-2xl bg-white p-5 shadow-sm">
          <h3 className="font-bold">Tambah tanda tangan / stempel</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <div><label className="mb-1 block text-sm font-medium">Jenis</label>
              <select className="inp" value={f.jenis} onChange={(e) => setF((p) => ({ ...p, jenis: e.target.value }))}>{JENIS_ASET.map((j) => <option key={j}>{j}</option>)}</select></div>
            <div><label className="mb-1 block text-sm font-medium">Label (tampil saat memilih)</label>
              <input className="inp" placeholder={f.jenis === 'Stempel' ? 'mis. Stempel Yayasan' : 'mis. TTD Ketua Yayasan'} value={f.label} onChange={(e) => setF((p) => ({ ...p, label: e.target.value }))} /></div>
            {f.jenis === 'Tanda tangan' && (
              <>
                <div><label className="mb-1 block text-sm font-medium">Nama penandatangan (opsional)</label>
                  <input className="inp" value={f.nama} onChange={(e) => setF((p) => ({ ...p, nama: e.target.value }))} /></div>
                <div><label className="mb-1 block text-sm font-medium">Jabatan (opsional)</label>
                  <input className="inp" value={f.jabatan} onChange={(e) => setF((p) => ({ ...p, jabatan: e.target.value }))} /></div>
              </>
            )}
            <div className="sm:col-span-2"><label className="mb-1 block text-sm font-medium">Milik lembaga / unit (opsional, hanya sebagai keterangan)</label>
              <select className="inp" value={f.lembaga} onChange={(e) => setF((p) => ({ ...p, lembaga: e.target.value }))}>
                <option value="">Yayasan / umum</option>{lembaga.map((n) => <option key={n}>{n}</option>)}</select></div>
          </div>
          <div className="space-y-3">
            <label className="btn-light cursor-pointer"><Upload size={14} /> {foto ? 'Ganti foto' : 'Pilih foto / ambil foto'}
              <input type="file" accept="image/*" className="hidden" onChange={pilih} /></label>
            <p className="text-xs text-slate-500">Tips: tanda tangan di kertas putih polos dengan pulpen hitam/biru tua, foto dari atas dalam cahaya terang merata. Stempel dicap pada kertas putih.</p>
            {foto && (
              <>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={hapusLatar} onChange={(e) => setHapusLatar(e.target.checked)} /> Hapus latar kertas (jadikan transparan)</label>
                {hapusLatar && (
                  <div className="flex items-center gap-3 text-sm">
                    <span className="w-28 flex-none">Kekuatan hapus latar</span>
                    <input type="range" min="120" max="245" value={ambang} onChange={(e) => setAmbang(Number(e.target.value))} className="w-full accent-brand-700" />
                  </div>
                )}
                <div className="flex min-h-[120px] items-center justify-center rounded-xl border p-3" style={PAPAN}>
                  {prev ? <img src={prev.data} alt="Pratinjau" className="max-h-40 max-w-full object-contain" /> : <Loader2 className="animate-spin text-brand-700" />}
                </div>
                <p className="text-xs text-slate-500">Papan kotak-kotak = bagian transparan. Geser slider ke kiri bila masih ada bayangan kertas; ke kanan bila goresan tipis ikut hilang.</p>
              </>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className="btn" onClick={simpan} disabled={busy || !prev}>{busy ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} Simpan</button>
            <span className="text-sm text-slate-500">{msg}</span>
          </div>
        </div>
      ) : <p className="rounded-xl bg-white p-4 text-sm text-slate-600 shadow-sm">Hanya pemilik yang dapat menambah atau menghapus tanda tangan dan stempel. Anda tetap bisa memakainya saat membuat PDF.</p>}

      {list === null && <div className="flex justify-center py-6"><Loader2 className="animate-spin text-brand-700" /></div>}
      {bagian.map(([jenis, items]) => (
        <div key={jenis} className="space-y-2">
          <h3 className="font-bold">{jenis} <span className="text-sm font-normal text-slate-500">({items.length})</span></h3>
          {list && items.length === 0 && <p className="rounded-xl bg-white p-4 text-sm text-slate-500 shadow-sm">Belum ada.</p>}
          {items.map((a) => (
            <div key={a.id} className="flex items-center gap-3 rounded-2xl bg-white p-3 shadow-sm">
              <div className="flex h-16 w-24 flex-none items-center justify-center rounded-lg border" style={PAPAN}><img src={a.data} alt="" className="max-h-14 max-w-[5.5rem] object-contain" /></div>
              <div className="min-w-0 flex-1 text-sm">
                <p className="truncate font-semibold">{a.label}</p>
                <p className="truncate text-slate-500">{[a.nama, a.jabatan, a.lembaga].filter(Boolean).join(' · ') || '—'}</p>
              </div>
              {isOwner && (
                <div className="flex gap-2">
                  <button type="button" className="btn-light" onClick={() => ganti(a)} aria-label="Ubah nama"><Pencil size={14} /></button>
                  <button type="button" className="btn-light !text-red-600" onClick={() => hapus(a)} aria-label="Hapus"><Trash2 size={14} /></button>
                </div>
              )}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
