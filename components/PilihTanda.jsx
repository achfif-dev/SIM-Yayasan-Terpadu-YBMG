'use client';

import { useEffect, useState } from 'react';
import { PenTool } from 'lucide-react';
import { bacaPilihan, daftarAset, ingatPilihan } from '../lib/aset';

// Pilih tanda tangan (per peran) dan stempel untuk satu jenis PDF. Pilihan terakhir diingat di browser ini per `kunci`.
// slots: [{ id, label }]; value/onChange: { [slot.id]: asetId, stempel: asetId, stempelDi: slot.id | 'semua' }.
// Hasilnya diteruskan ke siapkanTanda() (lib/aset.js) saat PDF dibuat. Tanpa pilihan = PDF tanpa tanda tangan/stempel.
export default function PilihTanda({ kunci, slots, stempel = true, value = {}, onChange }) {
  const [aset, setAset] = useState(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    let batal = false;
    daftarAset()
      .then((list) => {
        if (batal) return;
        setAset(list);
        const ada = new Set(list.map((a) => a.id));
        const awal = Object.fromEntries(Object.entries(bacaPilihan(kunci)).filter(([k, v]) => k === 'stempelDi' || ada.has(v))); // buang aset yang sudah dihapus
        onChange(awal);
      })
      .catch((e) => { if (!batal) { setAset([]); setErr(e?.code === 'permission-denied' ? 'Aturan Firestore terbaru (firestore.rules) belum dipublikasikan.' : e.message); } });
    return () => { batal = true; };
  }, [kunci]); // eslint-disable-line react-hooks/exhaustive-deps

  const ubah = (patch) => {
    const next = { ...value, ...patch };
    if (next.stempel && !next.stempelDi) next.stempelDi = slots[0]?.id || 'semua';
    if (!next.stempel) delete next.stempelDi;
    Object.keys(next).forEach((k) => { if (!next[k]) delete next[k]; });
    ingatPilihan(kunci, next);
    onChange(next);
  };

  const ttd = (aset || []).filter((a) => a.jenis === 'Tanda tangan');
  const stm = (aset || []).filter((a) => a.jenis === 'Stempel');
  const dipakai = slots.filter((s) => value[s.id]).length + (value.stempel ? 1 : 0);

  return (
    <details className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm">
      <summary className="flex cursor-pointer items-center gap-2 font-medium">
        <PenTool size={14} /> Tanda tangan & stempel di PDF
        <span className="ml-auto text-xs font-normal text-slate-500">{dipakai ? `${dipakai} dipasang` : 'tanpa'}</span>
      </summary>
      {aset === null && <p className="mt-2 text-slate-500">Memuat…</p>}
      {err && <p className="mt-2 text-red-600">{err}</p>}
      {aset && aset.length === 0 && !err && <p className="mt-2 text-slate-500">Belum ada tanda tangan/stempel. Tambahkan lewat menu <b>Tanda Tangan & Stempel</b>.</p>}
      {aset && aset.length > 0 && (
        <div className="mt-3 space-y-3">
          {slots.map((s) => (
            <div key={s.id}>
              <label className="mb-1 block text-xs font-medium text-slate-600">{s.label}</label>
              <select className="inp" value={value[s.id] || ''} onChange={(e) => ubah({ [s.id]: e.target.value })}>
                <option value="">Tanpa tanda tangan (kosong untuk ditandatangani basah)</option>
                {ttd.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
              </select>
            </div>
          ))}
          {stempel && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Stempel</label>
                <select className="inp" value={value.stempel || ''} onChange={(e) => ubah({ stempel: e.target.value })}>
                  <option value="">Tanpa stempel</option>
                  {stm.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
                </select>
              </div>
              {value.stempel && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Pasang stempel di</label>
                  <select className="inp" value={value.stempelDi || ''} onChange={(e) => ubah({ stempelDi: e.target.value })}>
                    {slots.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                    {slots.length > 1 && <option value="semua">Semua tanda tangan</option>}
                  </select>
                </div>
              )}
            </div>
          )}
          <p className="text-xs text-slate-500">PDF yang memuat tanda tangan/stempel hanya dibuat dari panel admin. Halaman laporan publik tetap tanpa tanda tangan.</p>
        </div>
      )}
    </details>
  );
}
