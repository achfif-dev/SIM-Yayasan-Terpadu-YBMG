'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { doc, updateDoc } from 'firebase/firestore';
import { Copy, Loader2, MessageCircle, Plus, Save, Trash2 } from 'lucide-react';
import { getDb } from '../lib/firebase';
import { bukaWA, salinTeks } from '../lib/bagikan';
import { newId, teksStruktur } from '../lib/kegiatan';
import { pdfStruktur } from '../lib/pdfdoc';
import PdfAksi from './PdfAksi';
import PilihTanda from './PilihTanda';
import { siapkanTanda } from '../lib/aset';
import DrafBanner from './DrafBanner';
import { tanya } from '../lib/konfirmasi';
import { sidik } from '../lib/draf';
import { useDraf, useDrafAwal } from '../lib/useDraf';

// Beri tiap seksi identitas tetap (_sid) saat data dimuat, supaya nama seksi bisa diketik bebas
// (dikosongkan, diberi spasi, dll.) tanpa baris-barisnya "lepas" dari seksinya. _sid tidak disimpan.
const denganSid = (list = []) => {
  const peta = new Map();
  return list.map((r) => {
    const nama = String(r.seksi || 'Lainnya').trim() || 'Lainnya';
    if (!peta.has(nama)) peta.set(nama, newId());
    return { ...r, _sid: peta.get(nama) };
  });
};

// Kelompokkan menurut _sid (urutan kemunculan), nama seksi ditampilkan apa adanya.
const kelompokSid = (rows) => {
  const peta = new Map();
  rows.forEach((r) => {
    if (!peta.has(r._sid)) peta.set(r._sid, { sid: r._sid, seksi: r.seksi ?? '', anggota: [] });
    peta.get(r._sid).anggota.push(r);
  });
  return [...peta.values()];
};

// Isi susunan tanpa _sid (acak): dasar perbandingan "susunan berubah dari yang tersimpan?"
const isiSusunan = (a) => sidik((a || []).map((r) => [String(r.seksi || '').trim() || 'Lainnya', String(r.jabatan || '').trim(), String(r.nama || '').trim()]));

export default function KegiatanPanitia({ k, profil, onSaved }) {
  // Susunan panitia bertahan saat refresh (draf, per kegiatan)
  const draf = useDrafAwal(`kepanitiaan:panitia:${k.id}`);
  const [rows, setRows] = useState(() => (Array.isArray(draf?.rows) ? draf.rows : denganSid(k.struktur)));
  const [dipulihkan, setDipulihkan] = useState(Array.isArray(draf?.rows));
  const [seksiBaru, setSeksiBaru] = useState('');
  const [fokus, setFokus] = useState(null); // _sid seksi yang baru ditambahkan: digulir ke layar & kolom namanya difokuskan
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [pilihTanda, setPilihTanda] = useState({});
  const idAwal = useRef(k.id); // reset ke data server hanya bila kegiatan berganti (bukan saat pemasangan pertama, agar draf tidak tertimpa)
  useEffect(() => { if (idAwal.current === k.id) return; idAwal.current = k.id; setRows(denganSid(k.struktur)); }, [k.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const kotor = isiSusunan(rows) !== isiSusunan(k.struktur);
  useDraf(`kepanitiaan:panitia:${k.id}`, { rows }, kotor);

  const ubah = (id, patch) => setRows((p) => p.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  const hapus = (id) => setRows((p) => p.filter((r) => r.id !== id));
  const tambah = (seksi, jabatan = 'Anggota', sid = newId()) => setRows((p) => [...p, { id: newId(), seksi, jabatan, nama: '', _sid: sid }]);
  const ganti = (sid, baru) => setRows((p) => p.map((r) => (r._sid === sid ? { ...r, seksi: baru } : r)));
  const hapusSeksi = async (sid, nama) => { if (await tanya(`Hapus seksi "${String(nama || '').trim() || 'tanpa nama'}" beserta seluruh anggotanya?`, { ya: 'Hapus' })) setRows((p) => p.filter((r) => r._sid !== sid)); };
  const groups = useMemo(() => kelompokSid(rows), [rows]);

  // Tombol "+ Seksi" selalu aktif: nama diketik dulu (atau dikosongkan = seksi kosong yang namanya diisi langsung di kartu barunya)
  const tambahSeksi = () => {
    const nama = seksiBaru.trim();
    const sid = newId();
    tambah(nama, 'Koordinator', sid);
    setSeksiBaru('');
    setFokus(sid);
    setMsg(nama ? `Seksi “${nama}” ditambahkan di bagian bawah — klik “Simpan susunan panitia” agar tersimpan.` : 'Seksi baru ditambahkan di bagian bawah — isi namanya, lalu klik “Simpan susunan panitia”.');
  };
  useEffect(() => {
    if (!fokus) return;
    const el = document.getElementById(`seksi-${fokus}`);
    if (el) { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); el.focus({ preventScroll: true }); }
    setFokus(null);
  }, [fokus, groups]);

  const simpan = async () => {
    setBusy(true);
    setMsg('');
    try {
      const bersih = rows.map((r) => ({ id: r.id, seksi: String(r.seksi || '').trim() || 'Lainnya', jabatan: String(r.jabatan || '').trim(), nama: String(r.nama || '').trim() }));
      await updateDoc(doc(getDb(), 'panitia', k.id), { struktur: bersih });
      setRows(bersih.map((b, i) => ({ ...b, _sid: rows[i]._sid })));
      setDipulihkan(false);
      setMsg('Tersimpan ✓');
      await onSaved?.();
    } catch (e) { setMsg(`Gagal: ${e.message}`); }
    setBusy(false);
  };

  const kk = { ...k, struktur: rows };
  const teks = teksStruktur({ k: kk, yayasan: profil.namaYayasan, statusHukum: profil.statusHukum });
  const versi = JSON.stringify(rows.map((r) => [r.seksi, r.jabatan, r.nama]));

  return (
    <div className="space-y-5">
      <DrafBanner tampil={dipulihkan && kotor} onBuang={() => { setRows(denganSid(k.struktur)); setDipulihkan(false); }} />
      <p className="rounded-xl bg-brand-50 p-4 text-sm text-brand-900">Isi nama pada tiap jabatan. Baris yang namanya kosong tidak ikut tampil di teks/PDF. Jabatan <b>Ketua Panitia</b> dan <b>Bendahara</b> otomatis dipakai sebagai penandatangan laporan.</p>
      {groups.map((g) => (
        <div key={g.sid} className="space-y-3 rounded-2xl bg-white p-4 shadow-sm">
          <div className="flex items-center gap-2">
            <input id={`seksi-${g.sid}`} className="inp font-semibold" value={g.seksi} placeholder="Nama seksi" onChange={(e) => ganti(g.sid, e.target.value)} aria-label="Nama seksi" />
            <button type="button" className="btn-light !text-red-600" onClick={() => hapusSeksi(g.sid, g.seksi)} aria-label="Hapus seksi"><Trash2 size={14} /></button>
          </div>
          {g.anggota.map((r) => (
            <div key={r.id} className="grid grid-cols-[1fr_auto] items-start gap-2 sm:grid-cols-[1fr_1.5fr_auto]">
              <input className="inp" placeholder="Jabatan" value={r.jabatan} onChange={(e) => ubah(r.id, { jabatan: e.target.value })} />
              <input className="inp col-span-2 sm:col-span-1 sm:order-none order-last" placeholder="Nama" value={r.nama} onChange={(e) => ubah(r.id, { nama: e.target.value })} />
              <button type="button" className="btn-light" onClick={() => hapus(r.id)} aria-label="Hapus baris"><Trash2 size={14} /></button>
            </div>
          ))}
          <button type="button" className="btn-light" onClick={() => tambah(g.seksi, 'Anggota', g.sid)}><Plus size={14} /> Tambah anggota</button>
        </div>
      ))}
      <div className="flex gap-2">
        <input className="inp" placeholder="Nama seksi baru, mis. Seksi Kebersihan" value={seksiBaru} onChange={(e) => setSeksiBaru(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); tambahSeksi(); } }} />
        <button type="button" className="btn-light whitespace-nowrap" onClick={tambahSeksi}><Plus size={14} /> Tambah seksi</button>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="btn" onClick={simpan} disabled={busy}>{busy ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} Simpan susunan panitia</button>
        <span className="text-sm text-slate-500">{msg}</span>
      </div>

      <div className="space-y-3 rounded-2xl bg-white p-5 shadow-sm">
        <h3 className="font-bold">Bagikan susunan panitia</h3>
        <pre className="max-h-56 overflow-auto whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-xs">{teks}</pre>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn" onClick={() => bukaWA(teks)}><MessageCircle size={14} /> Kirim lewat WhatsApp</button>
          <button type="button" className="btn-light" onClick={async () => setMsg((await salinTeks(teks)) ? 'Teks disalin ✓' : 'Gagal menyalin')}><Copy size={14} /> Salin teks</button>
        </div>
        <PilihTanda kunci="struktur" slots={[{ id: 'ketua', label: 'Ketua Panitia' }]} value={pilihTanda} onChange={setPilihTanda} />
        <PdfAksi buat={async () => pdfStruktur({ profil, k: kk, tanda: await siapkanTanda(pilihTanda) })} teks={teks} versi={`${versi}|${JSON.stringify(pilihTanda)}`} label="Buat PDF susunan panitia" />
      </div>
    </div>
  );
}
