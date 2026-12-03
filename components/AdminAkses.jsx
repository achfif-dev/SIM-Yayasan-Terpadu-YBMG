'use client';

import { useCallback, useEffect, useState } from 'react';
import { collection, doc, getDocs, serverTimestamp, writeBatch } from 'firebase/firestore';
import { Eraser, Loader2, ShieldCheck, Trash2, UserPlus } from 'lucide-react';
import { getAuthInstance, getDb } from '../lib/firebase';
import { ownerEmails } from '../lib/admin';
import { isiLog, refLog } from '../lib/audit';
import { PERAN, labelPeran, normPeran } from '../lib/peran';
import { bersihkanEmailPublik } from '../lib/privasi';
import { useDraf, useDrafAwal } from '../lib/useDraf';
import { tanya } from '../lib/konfirmasi';

const EMAIL_RE = /^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/;
const waktu = (t) => (t?.seconds ? new Date(t.seconds * 1000).toLocaleDateString('id-ID') : '');

// Kelola admin tambahan (hanya pemilik). Disimpan di koleksi `admins`, ID dokumen = email huruf kecil.
// Peran (`peran`): penuh | bendahara | humas. Penegakan ada di firestore.rules (isBendahara / isKonten); kosong = penuh.
export default function AdminAkses() {
  const [rows, setRows] = useState(null);
  // Isian form tambah admin bertahan saat refresh (draf)
  const draf = useDrafAwal('akses');
  const [email, setEmail] = useState(draf?.email || '');
  const [catatan, setCatatan] = useState(draf?.catatan || '');
  const [peran, setPeran] = useState(draf?.peran || 'penuh');
  useDraf('akses', { email, catatan, peran }, !!(email || catatan || peran !== 'penuh'));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [privBusy, setPrivBusy] = useState(false);
  const [privMsg, setPrivMsg] = useState('');

  const load = useCallback(async () => {
    try {
      const s = await getDocs(collection(getDb(), 'admins'));
      setRows(s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => a.id.localeCompare(b.id)));
    } catch (e) { setMsg('Gagal memuat: ' + e.message); setRows([]); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const tambah = async (e) => {
    e.preventDefault();
    const id = email.trim().toLowerCase();
    if (!EMAIL_RE.test(id)) { setMsg('Format email tidak valid'); return; }
    if (ownerEmails().includes(id)) { setMsg('Email ini sudah pemilik (selalu punya akses).'); return; }
    setBusy(true); setMsg('');
    try {
      const b = writeBatch(getDb());
      b.set(doc(getDb(), 'admins', id), { email: id, catatan: catatan.trim(), peran: normPeran(peran), ditambahOleh: getAuthInstance().currentUser?.email || '', dibuat: serverTimestamp() });
      b.set(refLog(), isiLog({ koleksi: 'admins', aksi: 'tambah', docId: id, sesudah: { catatan: catatan.trim() || null, peran: normPeran(peran) }, sumber: 'akses' }));
      await b.commit();
      setEmail(''); setCatatan(''); setMsg(`✅ ${id} ditambahkan sebagai admin (${labelPeran(peran)}).`);
      await load();
    } catch (err) { setMsg('Gagal menambah: ' + err.message); }
    setBusy(false);
  };

  const ubahPeran = async (r, baru) => {
    const lama = normPeran(r.peran);
    if (lama === normPeran(baru)) return;
    try {
      const b = writeBatch(getDb());
      b.update(doc(getDb(), 'admins', r.id), { peran: normPeran(baru) });
      b.set(refLog(), isiLog({ koleksi: 'admins', aksi: 'ubah peran', docId: r.id, sebelum: { peran: lama }, sesudah: { peran: normPeran(baru) }, sumber: 'akses' }));
      await b.commit();
      setMsg(`Peran ${r.id} diubah menjadi ${labelPeran(baru)}.`); await load();
    } catch (err) { setMsg('Gagal mengubah peran: ' + err.message); }
  };

  const hapus = async (id) => {
    if (!(await tanya(`Cabut akses admin untuk ${id}?`, { ya: 'Cabut' }))) return;
    try {
      const b = writeBatch(getDb());
      b.delete(doc(getDb(), 'admins', id));
      b.set(refLog(), isiLog({ koleksi: 'admins', aksi: 'hapus', docId: id, sumber: 'akses' }));
      await b.commit();
      setMsg(`Akses ${id} dicabut.`); await load();
    } catch (err) { setMsg('Gagal mencabut: ' + err.message); }
  };

  const bersihkan = async () => {
    if (!(await tanya('Hapus email admin dari data publik lama (transaksi, berita, kegiatan, galeri, lembaga, pengurus, kegiatan rutin, kepanitiaan)?\n\nOperasi ini membaca semua dokumen tersebut (memakai kuota baca Firestore) dan hanya perlu dilakukan sekali.', { ya: 'Lanjut' }))) return;
    setPrivBusy(true); setPrivMsg('Memproses…');
    try {
      const n = await bersihkanEmailPublik();
      setPrivMsg(n ? `✅ ${n} dokumen dibersihkan dari email admin.` : '✅ Tidak ada email admin yang tersisa di data publik.');
    } catch (err) { setPrivMsg('❌ Gagal: ' + (err.code || err.message) + '. Aman diulang.'); }
    setPrivBusy(false);
  };

  return (
    <div className="space-y-4">
      <p className="rounded-xl bg-brand-50 p-4 text-sm text-brand-900">
        Admin tambahan tidak bisa menambah/mencabut admin lain dan tidak melihat tab ini. Tidak perlu mengubah <code>.env</code>, <code>firestore.rules</code>, atau deploy ulang.
        Orang yang ditambahkan harus punya akun di Firebase Authentication (email+password yang dibuat di Console, atau masuk dengan Google) dan <b>email-nya terverifikasi</b>.
        <br /><b>Peran</b>: <i>Penuh</i> = semua menu; <i>Bendahara</i> = Kas & Donatur (data kas, nomor WhatsApp donatur); <i>Humas</i> = Identitas, Tampilan, Lembaga, Pengurus, Berita, Kegiatan, Galeri, dan sejenisnya (tanpa akses kas & donatur). Surat, Undangan, Notulen, dan Kepanitiaan terbuka untuk semua peran.
      </p>

      <form onSubmit={tambah} className="grid gap-3 rounded-2xl bg-white p-4 shadow-sm sm:grid-cols-[1fr_1fr_auto_auto]">
        <input type="email" required className="inp" placeholder="Email admin baru" value={email} onChange={(e) => setEmail(e.target.value)} />
        <input className="inp" placeholder="Catatan (mis. Bendahara)" value={catatan} onChange={(e) => setCatatan(e.target.value)} />
        <select className="inp" aria-label="Peran" value={peran} onChange={(e) => setPeran(e.target.value)}>
          {PERAN.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
        </select>
        <button className="btn" disabled={busy}>{busy ? <Loader2 size={14} className="animate-spin" /> : <UserPlus size={14} />} Tambah</button>
      </form>
      {msg && <p className="text-sm text-slate-600">{msg}</p>}

      <ul className="divide-y rounded-2xl bg-white p-2 text-sm shadow-sm">
        {ownerEmails().map((m) => (
          <li key={m} className="flex items-center gap-2 p-3"><ShieldCheck size={16} className="text-brand-700" /><span className="font-semibold">{m}</span><span className="rounded-full bg-brand-100 px-2 py-0.5 text-xs font-semibold text-brand-800">Pemilik</span></li>
        ))}
        {rows === null && <li className="p-3"><Loader2 size={16} className="animate-spin text-brand-700" /></li>}
        {rows?.map((r) => (
          <li key={r.id} className="flex items-center justify-between gap-3 p-3">
            <div className="min-w-0">
              <p className="truncate font-semibold">{r.id}</p>
              <p className="truncate text-xs text-slate-500">{[r.catatan, r.ditambahOleh && `oleh ${r.ditambahOleh}`, waktu(r.dibuat)].filter(Boolean).join(' · ')}</p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <select className="inp !w-auto !py-1 text-xs" aria-label={`Peran ${r.id}`} value={normPeran(r.peran)} onChange={(e) => ubahPeran(r, e.target.value)}>
                {PERAN.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
              </select>
              <button className="btn-light !px-2 text-red-600" onClick={() => hapus(r.id)} aria-label={`Cabut ${r.id}`}><Trash2 size={14} /></button>
            </div>
          </li>
        ))}
        {rows?.length === 0 && <li className="p-3 text-slate-500">Belum ada admin tambahan.</li>}
      </ul>

      <section className="space-y-3 rounded-2xl bg-white p-4 text-sm shadow-sm">
        <h2 className="flex items-center gap-2 font-bold text-brand-800"><Eraser size={18} /> Privasi data publik</h2>
        <p className="text-slate-600">
          Data lama (transaksi, berita, kegiatan, dst.) menyimpan <b>email admin</b> pada kolom <code>createdBy</code>/<code>updatedBy</code>, dan koleksi itu terbaca publik. Data baru kini memakai UID.
          Tombol ini menghapus email dari data lama. Transaksi kas dibersihkan bersama jejak auditnya.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="btn-light" onClick={bersihkan} disabled={privBusy}>{privBusy && <Loader2 size={14} className="animate-spin" />} Bersihkan email dari data publik</button>
          <span className="text-slate-600">{privMsg}</span>
        </div>
      </section>
    </div>
  );
}
