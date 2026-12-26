'use client';

import { useState } from 'react';
import { collection, doc, getDocs, serverTimestamp, writeBatch } from 'firebase/firestore';
import { getDb } from '../lib/firebase';
import { uidSaya } from '../lib/audit';
import { clearCache } from '../lib/hemat';
import { opsiLembaga } from '../lib/lembaga';
import { daftarNama, isJumat, susunGiliran } from '../lib/jadwal';

const PERAN = [['khatib', 'Khatib'], ['imam', 'Imam'], ['muadzin', 'Muadzin']];

// Isi jadwal banyak Jumat sekaligus; tanggal yang sudah ada dilewati (tidak ditimpa)
export default function GiliranJumat({ onSelesai }) {
  const [f, setF] = useState({ mulai: '', pekan: 12, lembaga: '', khatib: '', imam: '', muadzin: '' });
  const [opsi, setOpsi] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.value }));

  const muatOpsi = () => {
    if (opsi) return;
    getDocs(collection(getDb(), 'institutions'))
      .then((s) => setOpsi(opsiLembaga(s.docs.map((d) => ({ id: d.id, ...d.data() })))))
      .catch(() => {});
  };

  const buat = async (e) => {
    e.preventDefault();
    if (!isJumat(f.mulai)) { setMsg('Tanggal mulai harus hari Jumat'); return; }
    const nama = Object.fromEntries(PERAN.map(([k]) => [k, daftarNama(f[k])]));
    if (PERAN.some(([k]) => !nama[k].length)) { setMsg('Isi minimal satu nama khatib, imam, dan muadzin'); return; }
    setBusy(true);
    try {
      const db = getDb();
      const ada = new Set((await getDocs(collection(db, 'jadwal_jumat'))).docs
        .map((d) => d.data()).filter((d) => (d.lembaga || '') === f.lembaga).map((d) => d.tanggal));
      const baru = susunGiliran({ mulai: f.mulai, pekan: f.pekan, ...nama }).filter((x) => !ada.has(x.tanggal));
      const b = writeBatch(db);
      const uid = uidSaya();
      baru.forEach((x) => b.set(doc(collection(db, 'jadwal_jumat')), {
        ...x, lembaga: f.lembaga, tema: '', catatan: '', createdAt: serverTimestamp(), createdBy: uid, updatedAt: serverTimestamp(), updatedBy: uid,
      }));
      await b.commit();
      clearCache();
      setMsg(`${baru.length} jadwal dibuat ✓`);
      onSelesai?.();
    } catch (err) { setMsg('Gagal: ' + err.message); }
    setBusy(false);
  };

  return (
    <details className="rounded-2xl bg-white p-6 shadow-sm" onToggle={muatOpsi}>
      <summary className="cursor-pointer font-bold">Buat giliran otomatis</summary>
      <form onSubmit={buat} className="mt-4 grid gap-4 sm:grid-cols-3">
        <label className="text-sm font-medium">Jumat pertama<input type="date" required className="inp mt-1" value={f.mulai} onChange={set('mulai')} /></label>
        <label className="text-sm font-medium">Jumlah pekan<input type="number" min="1" max="53" required className="inp mt-1" value={f.pekan} onChange={set('pekan')} /></label>
        <label className="text-sm font-medium">Masjid
          <select className="inp mt-1" value={f.lembaga} onChange={set('lembaga')}>
            <option value="">Masjid utama</option>
            {(opsi || []).map((o) => <option key={o.nama} value={o.nama}>{o.label}</option>)}
          </select>
        </label>
        {PERAN.map(([k, label]) => (
          <label key={k} className="text-sm font-medium">{label} (satu nama per baris, sesuai urutan)
            <textarea rows={4} className="inp mt-1" value={f[k]} onChange={set(k)} />
          </label>
        ))}
        <div className="flex flex-wrap items-center gap-3 sm:col-span-3">
          <button className="btn" disabled={busy}>{busy ? 'Membuat…' : 'Buat jadwal'}</button>
          <span className="text-sm text-slate-500">{msg}</span>
        </div>
      </form>
    </details>
  );
}
