'use client';

import { useState } from 'react';
import { collection, doc, getDocs, serverTimestamp, writeBatch } from 'firebase/firestore';
import { getDb } from '../lib/firebase';
import { uidSaya } from '../lib/audit';
import { bagiBatch } from '../lib/cadangan';
import { clearCache } from '../lib/hemat';
import { SIKLUS, rencanaMigrasi } from '../lib/jadwal';

const ambil = async (nama) => (await getDocs(collection(getDb(), nama))).docs.map((d) => ({ id: d.id, ...d.data() }));

// Pratinjau dulu, baru tulis. Aman diulang: yang sudah terhubung tidak diproses lagi.
export default function MigrasiProgram({ onSelesai }) {
  const [rencana, setRencana] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const periksa = async () => {
    setBusy(true); setMsg('');
    try {
      const [p, r, e] = await Promise.all(['programs', 'routine_events', 'events'].map(ambil));
      const hasil = rencanaMigrasi(p, r, e).map((g) => ({ ...g, pilih: true }));
      setRencana(hasil);
      if (!hasil.length) setMsg('Semua sudah rapi, tidak ada yang perlu dimigrasi.');
    } catch (err) { setMsg('Gagal memeriksa: ' + err.message); }
    setBusy(false);
  };

  const ubah = (key, isi) => setRencana((l) => l.map((g) => (g.key === key ? { ...g, ...isi } : g)));

  const jalankan = async () => {
    setBusy(true);
    try {
      const db = getDb();
      const uid = uidSaya();
      const cap = { updatedAt: serverTimestamp(), updatedBy: uid };
      const dipilih = rencana.filter((g) => g.pilih);
      // program dan tautannya satu kelompok agar tersimpan dalam batch yang sama
      const kelompok = dipilih.map((g) => {
        const tulis = [];
        let { programId } = g;
        if (!programId) {
          const ref = doc(collection(db, 'programs'));
          programId = ref.id;
          tulis.push((b) => b.set(ref, {
            judul: g.judul, jenis: 'Program', lembaga: g.lembaga, siklus: g.siklus, status: 'Berjalan', periode: '', jadwal: '',
            sasaran: '', penanggungJawab: '', deskripsi: '', urutan: 0, tampil: 'Ya', createdAt: serverTimestamp(), createdBy: uid, ...cap,
          }));
        } else if (g.isiSiklus) tulis.push((b) => b.update(doc(db, 'programs', g.programId), { siklus: g.siklus, ...cap }));
        g.rutinIds.forEach((id) => tulis.push((b) => b.update(doc(db, 'routine_events', id), { programId, ...cap })));
        g.eventIds.forEach((id) => tulis.push((b) => b.update(doc(db, 'events', id), { programId, ...cap })));
        return tulis;
      });
      for (const grup of bagiBatch(kelompok, 400)) {
        const b = writeBatch(db);
        grup.forEach((t) => t(b));
        await b.commit();
      }
      clearCache();
      setRencana(null);
      setMsg(`${dipilih.length} program dirapikan ✓`);
      onSelesai?.();
    } catch (err) { setMsg('Gagal migrasi: ' + err.message + '. Klik Periksa lagi untuk melihat sisanya.'); }
    setBusy(false);
  };

  const jumlah = rencana?.filter((g) => g.pilih).length || 0;
  return (
    <div className="space-y-3 rounded-2xl bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="btn" disabled={busy} onClick={periksa}>{busy ? 'Memproses…' : 'Migrasi dari Rutin'}</button>
        <span className="text-sm text-slate-500">{msg || 'Membuat program dari kegiatan rutin, menautkannya, dan mengisi siklus. Ditampilkan pratinjau dulu.'}</span>
      </div>
      {!!rencana?.length && (
        <>
          <ul className="max-h-96 divide-y overflow-y-auto rounded-lg border">
            {rencana.map((g) => (
              <li key={g.key} className="flex flex-wrap items-center gap-3 p-3 text-sm">
                <input type="checkbox" aria-label={`Sertakan ${g.judul}`} checked={g.pilih} onChange={(e) => ubah(g.key, { pilih: e.target.checked })} />
                <span className="min-w-0 flex-1">
                  <b>{g.judul}</b> <span className="text-slate-500">({g.lembaga || 'Yayasan'})</span>
                  <span className="block text-xs text-slate-500">{g.programId ? 'Program sudah ada' : 'Buat program baru'}: tautkan {g.rutinIds.length} rutin, {g.eventIds.length} kegiatan</span>
                </span>
                <select className="inp !w-40" aria-label={`Siklus ${g.judul}`} value={g.siklus} disabled={!!g.punyaSiklus} onChange={(e) => ubah(g.key, { siklus: e.target.value, isiSiklus: !!g.programId })}>
                  <option value="">Belum ditentukan</option>
                  {SIKLUS.map((s) => <option key={s}>{s}</option>)}
                </select>
              </li>
            ))}
          </ul>
          <div className="flex gap-3">
            <button type="button" className="btn" disabled={busy || !jumlah} onClick={jalankan}>Jalankan migrasi ({jumlah})</button>
            <button type="button" className="btn-light" disabled={busy} onClick={() => setRencana(null)}>Batal</button>
          </div>
        </>
      )}
    </div>
  );
}
