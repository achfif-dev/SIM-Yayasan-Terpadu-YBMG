'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { addDoc, collection, doc, getDocs, limit, orderBy, query, serverTimestamp, updateDoc, writeBatch } from 'firebase/firestore';
import { ArrowLeft, CheckCircle2, Copy, ExternalLink, Loader2, MessageCircle, Plus, Save, Trash2, Users, Wand2 } from 'lucide-react';
import { getAuthInstance, getDb } from '../lib/firebase';
import { isiLog, refLog } from '../lib/audit';
import { bukaWA, salinTeks } from '../lib/bagikan';
import { siapkanTanda } from '../lib/aset';
import { muatProfil } from '../lib/profil';
import { JENIS_KEGIATAN, KATEGORI_KELUAR, newId, rentangTanggal, strukturBaru, tglPanjang } from '../lib/kegiatan';
import {
  JENIS_KEPUTUSAN, JENIS_RAPAT, MODE_PANITIA, STATUS_NOTULEN, agendaBaru, barisRab, barisStruktur, idKegiatanNotulen,
  kegiatanTerkaitDari, keputusanPanitia, keputusanUmum, lengkapiNotulen, pesertaBaru, rencanaPenerapan,
  ringkasNotulen, ringkasTeks, teksNotulen, tindakBaru, validasiNotulen, validasiPenerapan,
} from '../lib/notulen';
import { terapkanKeputusan } from '../lib/notulenKegiatan';
import { pdfNotulen } from '../lib/pdfdoc';
import PdfAksi from './PdfAksi';
import PilihTanda from './PilihTanda';
import DrafBanner from './DrafBanner';
import { tanya } from '../lib/konfirmasi';
import { hapusDraf, simpanDraf } from '../lib/draf';
import { useDraf, useDrafAwal } from '../lib/useDraf';

const WARNA = { Draf: 'bg-amber-100 text-amber-800', Final: 'bg-emerald-100 text-emerald-800' };
const SEKSI_UMUM = [...new Set(strukturBaru().map((r) => r.seksi))];
const Kolom = ({ label, children, penuh = false }) => (
  <div className={penuh ? 'sm:col-span-2' : ''}><label className="mb-1 block text-sm font-medium">{label}</label>{children}</div>
);
const Kartu = ({ judul, bantuan, children }) => (
  <section className="space-y-3 rounded-2xl bg-white p-5 shadow-sm">
    <div><h3 className="font-bold">{judul}</h3>{bantuan && <p className="text-sm text-slate-500">{bantuan}</p>}</div>
    {children}
  </section>
);

// ---------- Susunan panitia & RAB di dalam satu keputusan ----------
function EditorStruktur({ rows, onChange }) {
  const ubah = (id, patch) => onChange(rows.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  return (
    <div className="space-y-2">
      {rows.map((r) => (
        <div key={r.id} className="grid grid-cols-[1fr_auto] gap-2 sm:grid-cols-[1.2fr_1fr_1.4fr_auto]">
          <input className="inp" list="notulen-seksi" placeholder="Seksi" value={r.seksi} onChange={(e) => ubah(r.id, { seksi: e.target.value })} aria-label="Seksi" />
          <input className="inp" placeholder="Jabatan" value={r.jabatan} onChange={(e) => ubah(r.id, { jabatan: e.target.value })} aria-label="Jabatan" />
          <input className="inp order-last col-span-2 sm:order-none sm:col-span-1" list="notulen-nama" placeholder="Nama" value={r.nama} onChange={(e) => ubah(r.id, { nama: e.target.value })} aria-label="Nama" />
          <button type="button" className="btn-light" onClick={() => onChange(rows.filter((x) => x.id !== r.id))} aria-label="Hapus baris"><Trash2 size={14} /></button>
        </div>
      ))}
      <button type="button" className="btn-light" onClick={() => onChange([...rows, barisStruktur(rows.length ? rows[rows.length - 1].seksi : '', 'Anggota')])}><Plus size={14} /> Tambah baris</button>
    </div>
  );
}

function EditorRab({ rows, onChange }) {
  const ubah = (id, patch) => onChange(rows.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  return (
    <div className="space-y-2">
      {rows.map((r) => (
        <div key={r.id} className="grid grid-cols-[1fr_auto] gap-2 sm:grid-cols-[1.5fr_1fr_auto]">
          <input className="inp" list="notulen-kategori" placeholder="Kategori" value={r.kategori} onChange={(e) => ubah(r.id, { kategori: e.target.value })} />
          <input className="inp order-last col-span-2 sm:order-none sm:col-span-1" type="number" inputMode="numeric" min="0" placeholder="Anggaran (Rp)" value={r.jumlah} onChange={(e) => ubah(r.id, { jumlah: e.target.value })} />
          <button type="button" className="btn-light" onClick={() => onChange(rows.filter((x) => x.id !== r.id))} aria-label="Hapus baris"><Trash2 size={14} /></button>
        </div>
      ))}
      <button type="button" className="btn-light" onClick={() => onChange([...rows, barisRab()])}><Plus size={14} /> Tambah kategori</button>
    </div>
  );
}

// ---------- Satu keputusan ----------
function KartuKeputusan({ no, k, n, kegiatan, docId, busyId, onUbah, onGanti, onHapus, onTerapkan, onBukaKepanitiaan }) {
  const ubahKg = (patch) => onUbah({ kegiatan: { ...k.kegiatan, ...patch } });
  const panitia = k.jenis === 'panitia';
  const target = kegiatan.find((x) => x.id === (k.mode === 'ubah' ? k.targetId : idKegiatanNotulen(docId || '-', k.id)));
  const salah = panitia ? validasiPenerapan(n, k) : '';
  const rencana = useMemo(() => (panitia && !salah ? rencanaPenerapan({ notulen: n, keputusan: k, kegiatanAda: target || null, notulenId: docId || '' }) : null), [panitia, salah, n, k, target, docId]);
  const sudah = k.diterapkan?.kegiatanId;
  const adaKegiatan = sudah && kegiatan.some((x) => x.id === k.diterapkan.kegiatanId);

  return (
    <div className="space-y-3 rounded-xl border border-slate-200 p-4">
      <div className="flex items-center gap-2">
        <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-semibold text-brand-800">Keputusan {no}</span>
        <select className="inp !w-auto" value={k.jenis} onChange={(e) => onGanti({ ...(e.target.value === 'panitia' ? keputusanPanitia('baru') : keputusanUmum()), id: k.id, uraian: k.uraian })} disabled={!!sudah} aria-label="Jenis keputusan">
          {JENIS_KEPUTUSAN.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <button type="button" className="btn-light ml-auto !text-red-600" onClick={onHapus} aria-label="Hapus keputusan"><Trash2 size={14} /></button>
      </div>
      <textarea className="inp" rows={3} placeholder={panitia ? 'Uraian keputusan (opsional), mis. Rapat menyepakati pembentukan panitia Maulid Nabi…' : 'Uraian keputusan'} value={k.uraian} onChange={(e) => onUbah({ uraian: e.target.value })} />

      {panitia && (
        <div className="space-y-4 rounded-xl bg-slate-50 p-4">
          <Kolom label="Jenis penerapan">
            <select className="inp" value={k.mode} disabled={!!sudah} onChange={(e) => onUbah({ mode: e.target.value, struktur: e.target.value === 'baru' ? strukturBaru() : [], targetId: '', targetNama: '' })}>
              {MODE_PANITIA.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </Kolom>

          {k.mode === 'baru' ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <Kolom label="Nama kegiatan" penuh><input className="inp" value={k.kegiatan.nama} onChange={(e) => ubahKg({ nama: e.target.value })} placeholder="mis. Maulid Nabi Muhammad SAW 1448 H" /></Kolom>
              <Kolom label="Jenis kegiatan"><select className="inp" value={k.kegiatan.jenis} onChange={(e) => ubahKg({ jenis: e.target.value })}>{[...new Set([...JENIS_KEGIATAN, k.kegiatan.jenis])].map((j) => <option key={j}>{j}</option>)}</select></Kolom>
              <Kolom label="Lokasi"><input className="inp" value={k.kegiatan.lokasi} onChange={(e) => ubahKg({ lokasi: e.target.value })} /></Kolom>
              <Kolom label="Tanggal"><input type="date" className="inp" value={k.kegiatan.tanggal} onChange={(e) => ubahKg({ tanggal: e.target.value })} /></Kolom>
              <Kolom label="Sampai tanggal (bila lebih dari sehari)"><input type="date" className="inp" value={k.kegiatan.tanggalSelesai} onChange={(e) => ubahKg({ tanggalSelesai: e.target.value })} /></Kolom>
            </div>
          ) : (
            <div className="space-y-2">
              <Kolom label="Kegiatan yang diubah susunannya">
                <select className="inp" value={k.targetId} disabled={!!sudah} onChange={(e) => onUbah({ targetId: e.target.value, targetNama: kegiatan.find((x) => x.id === e.target.value)?.nama || '' })}>
                  <option value="">— pilih kegiatan —</option>
                  {kegiatan.map((x) => <option key={x.id} value={x.id}>{x.nama}{x.tanggal ? ` · ${tglPanjang(x.tanggal)}` : ''}</option>)}
                </select>
              </Kolom>
              {target && (
                <button type="button" className="btn-light" onClick={() => onUbah({ struktur: (target.struktur || []).filter((r) => String(r.nama || '').trim()).map((r) => ({ ...r, id: newId() })) })}>
                  <Users size={14} /> Muat susunan saat ini lalu ubah
                </button>
              )}
              <p className="text-xs text-slate-500">Hanya nama yang terisi yang diterapkan. Menghapus seseorang dari panitia dilakukan di tab Panitia pada kegiatan itu (penerapan notulen tidak pernah mengosongkan nama).</p>
            </div>
          )}

          <div className="space-y-2">
            <h4 className="text-sm font-semibold">Susunan panitia hasil rapat</h4>
            <EditorStruktur rows={k.struktur} onChange={(struktur) => onUbah({ struktur })} />
          </div>
          <div className="space-y-2">
            <h4 className="text-sm font-semibold">RAB hasil rapat (opsional)</h4>
            <EditorRab rows={k.rab} onChange={(rab) => onUbah({ rab })} />
          </div>

          {sudah && (
            <div className="flex flex-wrap items-start gap-2 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">
              <CheckCircle2 size={16} className="mt-0.5 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="font-semibold">Sudah diterapkan ke kepanitiaan “{k.diterapkan.kegiatanNama}”</p>
                <p className="text-xs">{k.diterapkan.ringkas} · {k.diterapkan.oleh} · {new Date(k.diterapkan.pada).toLocaleString('id-ID')}</p>
                {!adaKegiatan && <p className="text-xs text-amber-800">Kegiatan ini tidak ditemukan lagi (mungkin sudah dihapus). “Terapkan ulang” akan membuatnya kembali.</p>}
              </div>
              {adaKegiatan && <button type="button" className="btn-light" onClick={() => onBukaKepanitiaan(k.diterapkan.kegiatanId)}><ExternalLink size={14} /> Buka kepanitiaan</button>}
            </div>
          )}

          <div className="space-y-2">
            {salah ? <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{salah}</p> : rencana && <p className="rounded-lg bg-white p-3 text-sm text-slate-600">Rencana: <b>{ringkasTeks(rencana.ringkas)}</b>{rencana.baru ? '. Kegiatan baru tidak langsung tampil publik.' : '.'}</p>}
            <button type="button" className="btn" disabled={!!salah || busyId === k.id} onClick={onTerapkan}>
              {busyId === k.id ? <Loader2 size={14} className="animate-spin" /> : <Wand2 size={14} />} {sudah ? 'Terapkan ulang (gabung)' : 'Terapkan ke Kepanitiaan'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// Metadata server tidak ikut disunting: Timestamp yang melewati JSON.stringify akan berubah menjadi objek biasa.
const tanpaMeta = (d = {}) => { const { id: _id, createdAt, createdBy, updatedAt, updatedBy, ...sisa } = d; return sisa; }; // eslint-disable-line no-unused-vars

// ---------- Editor ----------
const KUNCI_BUKA = 'notulen:buka'; // notulen mana yang sedang dibuka (agar refresh kembali ke editor, bukan ke daftar)
const KUNCI_BARU = 'notulen:baru';

function Editor({ awal, id, profil, kegiatan, pengurus, onBack, onSaved, onKegiatanBerubah, onBukaKepanitiaan, onId }) {
  // Draf isian editor bertahan saat refresh. Kunci per dokumen; notulen baru memakai 'baru' sampai pertama kali disimpan.
  const draf = useDrafAwal(`notulen:${id || 'baru'}`);
  const awalN = useRef(null); // keadaan tersimpan di server, dihitung sekali per pemasangan
  if (awalN.current === null) awalN.current = lengkapiNotulen(tanpaMeta(awal));
  const [n, setN] = useState(() => (draf?.n ? lengkapiNotulen({ ...awalN.current, ...draf.n }) : awalN.current));
  const [dipulihkan, setDipulihkan] = useState(!!draf?.n);
  const [docId, setDocId] = useState(id);
  const [busy, setBusy] = useState(false);
  const [busyId, setBusyId] = useState('');
  const [msg, setMsg] = useState('');
  const [pilihTanda, setPilihTanda] = useState({});
  const tersimpan = useRef(JSON.stringify(awalN.current)); // draf yang dipulihkan berbeda dari ini → otomatis tampil "Belum disimpan"
  const set = (patch) => setN((p) => ({ ...p, ...patch }));
  const kotor = JSON.stringify(n) !== tersimpan.current;
  const { buang } = useDraf(`notulen:${docId || 'baru'}`, { n }, kotor);
  const buangDraf = () => { setN(awalN.current); setDipulihkan(false); };

  const namaOrang = useMemo(() => [...new Set([...n.peserta.map((p) => String(p.nama || '').trim()), ...pengurus.map((p) => p.nama)].filter(Boolean))], [n.peserta, pengurus]);

  const ubahItem = (kunci, itemId, patch) => set({ [kunci]: n[kunci].map((x) => (x.id === itemId ? { ...x, ...patch } : x)) });
  const hapusItem = (kunci, itemId) => set({ [kunci]: n[kunci].filter((x) => x.id !== itemId) });
  const dariPengurus = () => {
    const ada = new Set(n.peserta.map((p) => String(p.nama || '').trim().toLowerCase()));
    const baru = pengurus.filter((p) => p.nama && !ada.has(String(p.nama).trim().toLowerCase())).map((p) => pesertaBaru(p.nama, p.jabatan || ''));
    if (!baru.length) { setMsg('Semua pengurus sudah ada di daftar peserta.'); return; }
    set({ peserta: [...n.peserta, ...baru] });
  };
  const pilihKegiatan = (kid) => set({ kegiatanId: kid, kegiatanNama: kegiatan.find((x) => x.id === kid)?.nama || '' });

  // Menyimpan; mengembalikan ID dokumen (atau '' bila gagal) supaya "Terapkan" bisa langsung memakainya.
  const simpan = async () => {
    const salah = validasiNotulen(n);
    if (salah) { setMsg(salah); return ''; }
    setBusy(true);
    setMsg('');
    try {
      const data = JSON.parse(JSON.stringify({ ...n, judul: String(n.judul).trim(), kegiatanTerkait: kegiatanTerkaitDari(n) }));
      delete data.id;
      const me = getAuthInstance().currentUser?.email || '';
      let nid = docId;
      if (docId) await updateDoc(doc(getDb(), 'notulen', docId), { ...data, updatedAt: serverTimestamp(), updatedBy: me });
      else {
        const ref = await addDoc(collection(getDb(), 'notulen'), { ...data, createdAt: serverTimestamp(), createdBy: me, updatedAt: serverTimestamp(), updatedBy: me });
        nid = ref.id;
        hapusDraf(KUNCI_BARU); // dokumen sudah punya ID: draf 'baru' tidak boleh muncul lagi pada "Notulen baru"
        onId?.(nid);
        setDocId(nid);
      }
      tersimpan.current = JSON.stringify(n);
      setDipulihkan(false);
      setMsg('Tersimpan ✓');
      await onSaved();
      setBusy(false);
      return nid;
    } catch (e) {
      setMsg(e?.code === 'permission-denied' ? 'Akses ditolak. Aturan Firestore terbaru (firestore.rules) belum dipublikasikan di Firebase Console.' : `Gagal: ${e.message}`);
      setBusy(false);
      return '';
    }
  };

  const terapkan = async (k) => {
    const salah = validasiPenerapan(n, k);
    if (salah) { setMsg(salah); return; }
    const ada = kegiatan.find((x) => x.id === (k.mode === 'ubah' ? k.targetId : idKegiatanNotulen(docId || '-', k.id)));
    const r = rencanaPenerapan({ notulen: n, keputusan: k, kegiatanAda: ada || null, notulenId: docId || '' });
    const ganti = r.ringkas.struktur.diganti.map((x) => `• ${x.jabatan}: ${x.dari} → ${x.ke}`);
    const pesan = [
      k.mode === 'ubah' ? `Ubah susunan kepanitiaan “${k.targetNama || ada?.nama || ''}”?` : (ada ? `Gabungkan ke kepanitiaan “${r.data.nama || ada.nama}” yang sudah ada?` : `Buat kepanitiaan baru “${r.data.nama}”?`),
      ringkasTeks(r.ringkas),
      ...(ganti.length ? ['', 'Jabatan yang diganti:', ...ganti] : []),
      '', 'Notulen disimpan dulu. Nama yang sudah terisi tidak dikosongkan.',
    ].join('\n');
    if (!(await tanya(pesan, { ya: 'Terapkan' }))) return;
    setBusyId(k.id);
    setMsg('');
    const nid = await simpan();
    if (!nid) { setBusyId(''); return; }
    try {
      const hasil = await terapkanKeputusan({ notulenId: nid, keputusanId: k.id });
      // Ganti hanya keputusan yang diterapkan; suntingan lain yang mungkin diketik selama menunggu tetap utuh dan tetap ditandai "belum disimpan".
      const gabung = (p) => {
        const keputusan = p.keputusan.map((x) => (x.id === k.id ? hasil.keputusan : x));
        return { ...p, keputusan, kegiatanTerkait: kegiatanTerkaitDari({ ...p, keputusan }) };
      };
      tersimpan.current = JSON.stringify(gabung(n));
      setN(gabung);
      setMsg(`✓ ${hasil.baru ? 'Kepanitiaan dibuat' : 'Kepanitiaan diperbarui'}: ${hasil.kegiatanNama} (${hasil.ringkas})`);
      await onKegiatanBerubah();
    } catch (e) {
      setMsg(e?.code === 'permission-denied' ? 'Akses ditolak. Publikasikan ulang firestore.rules (ada aturan baru untuk notulen & panitia).' : `Gagal menerapkan: ${e.message}`);
    }
    setBusyId('');
  };

  const hapus = async () => {
    if (!docId) return;
    if (!(await tanya('Hapus notulen ini? Kepanitiaan yang sudah dibuat dari notulen ini TIDAK ikut terhapus. Tidak bisa dibatalkan.', { ya: 'Hapus' }))) return;
    try {
      const b = writeBatch(getDb());
      b.delete(doc(getDb(), 'notulen', docId));
      b.set(refLog(), isiLog({ koleksi: 'notulen', aksi: 'hapus', docId, sebelum: { judul: n.judul, tanggal: n.tanggal, status: n.status }, sumber: 'notulen' }));
      await b.commit();
      buang();
      await onSaved();
      onBack();
    } catch (e) { setMsg(`Gagal menghapus: ${e.message}`); }
  };

  const ringkas = ringkasNotulen(n);
  const teks = teksNotulen({ n, yayasan: profil.namaYayasan, statusHukum: profil.statusHukum });
  const versi = JSON.stringify([n, pilihTanda]);

  return (
    <div className="space-y-5">
      <DrafBanner tampil={dipulihkan && kotor} onBuang={buangDraf} />
      <datalist id="notulen-nama">{namaOrang.map((x) => <option key={x} value={x} />)}</datalist>
      <datalist id="notulen-seksi">{SEKSI_UMUM.map((x) => <option key={x} value={x} />)}</datalist>
      <datalist id="notulen-kategori">{KATEGORI_KELUAR.map((x) => <option key={x} value={x} />)}</datalist>

      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="btn-light" onClick={async () => { if (!kotor || await tanya('Ada perubahan yang belum disimpan. Tetap keluar?', { ya: 'Keluar' })) { buang(); onBack(); } }}><ArrowLeft size={14} /> Daftar notulen</button>
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${WARNA[n.status] || WARNA.Draf}`}>{n.status}</span>
        {kotor && <span className="text-xs text-amber-700">Belum disimpan</span>}
        {docId && <button type="button" className="btn-light ml-auto !text-red-600" onClick={hapus}><Trash2 size={14} /> Hapus</button>}
      </div>

      <Kartu judul="Informasi rapat">
        <div className="grid gap-3 sm:grid-cols-2">
          <Kolom label="Judul rapat" penuh><input className="inp" value={n.judul} onChange={(e) => set({ judul: e.target.value })} placeholder="mis. Rapat Persiapan Maulid Nabi 1448 H" /></Kolom>
          <Kolom label="Jenis rapat"><select className="inp" value={n.jenis} onChange={(e) => set({ jenis: e.target.value })}>{[...new Set([...JENIS_RAPAT, n.jenis])].map((j) => <option key={j}>{j}</option>)}</select></Kolom>
          <Kolom label="Nomor (opsional)"><input className="inp" value={n.nomor} onChange={(e) => set({ nomor: e.target.value })} placeholder="mis. 03/NR/XI/2026" /></Kolom>
          <Kolom label="Tanggal"><input type="date" className="inp" value={n.tanggal} onChange={(e) => set({ tanggal: e.target.value })} /></Kolom>
          <div className="grid grid-cols-2 gap-3">
            <Kolom label="Jam mulai"><input type="time" className="inp" value={n.jamMulai} onChange={(e) => set({ jamMulai: e.target.value })} /></Kolom>
            <Kolom label="Jam selesai"><input type="time" className="inp" value={n.jamSelesai} onChange={(e) => set({ jamSelesai: e.target.value })} /></Kolom>
          </div>
          <Kolom label="Tempat"><input className="inp" value={n.tempat} onChange={(e) => set({ tempat: e.target.value })} /></Kolom>
          <Kolom label="Pimpinan rapat"><input className="inp" list="notulen-nama" value={n.pimpinan} onChange={(e) => set({ pimpinan: e.target.value })} /></Kolom>
          <Kolom label="Notulis"><input className="inp" list="notulen-nama" value={n.notulis} onChange={(e) => set({ notulis: e.target.value })} /></Kolom>
          <Kolom label="Rapat untuk kegiatan (opsional, bila ini rapat panitia kegiatan tertentu)" penuh>
            <select className="inp" value={n.kegiatanId} onChange={(e) => pilihKegiatan(e.target.value)}>
              <option value="">— tidak terkait kegiatan tertentu —</option>
              {kegiatan.map((x) => <option key={x.id} value={x.id}>{x.nama}{x.tanggal ? ` · ${tglPanjang(x.tanggal)}` : ''}</option>)}
            </select>
          </Kolom>
        </div>
      </Kartu>

      <Kartu judul={`Peserta (${ringkas.hadir} hadir)`} bantuan="Centang bila hadir. Nama peserta dipakai sebagai saran pengisian nama panitia.">
        <div className="space-y-2">
          {n.peserta.map((p) => (
            <div key={p.id} className="grid grid-cols-[auto_1fr_auto] items-center gap-2 sm:grid-cols-[auto_1.3fr_1fr_auto]">
              <input type="checkbox" checked={p.hadir !== false} onChange={(e) => ubahItem('peserta', p.id, { hadir: e.target.checked })} aria-label="Hadir" />
              <input className="inp" placeholder="Nama" value={p.nama} onChange={(e) => ubahItem('peserta', p.id, { nama: e.target.value })} />
              <input className="inp order-last col-span-3 sm:order-none sm:col-span-1" placeholder="Jabatan" value={p.jabatan} onChange={(e) => ubahItem('peserta', p.id, { jabatan: e.target.value })} />
              <button type="button" className="btn-light" onClick={() => hapusItem('peserta', p.id)} aria-label="Hapus peserta"><Trash2 size={14} /></button>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-light" onClick={() => set({ peserta: [...n.peserta, pesertaBaru()] })}><Plus size={14} /> Tambah peserta</button>
          <button type="button" className="btn-light" onClick={dariPengurus} disabled={!pengurus.length}><Users size={14} /> Tambah dari Pengurus yayasan</button>
        </div>
      </Kartu>

      <Kartu judul="Agenda">
        <div className="space-y-2">
          {n.agenda.map((a, i) => (
            <div key={a.id} className="grid grid-cols-[auto_1fr_auto] items-center gap-2">
              <span className="w-5 text-right text-sm text-slate-500">{i + 1}.</span>
              <input className="inp" value={a.teks} onChange={(e) => ubahItem('agenda', a.id, { teks: e.target.value })} />
              <button type="button" className="btn-light" onClick={() => hapusItem('agenda', a.id)} aria-label="Hapus agenda"><Trash2 size={14} /></button>
            </div>
          ))}
        </div>
        <button type="button" className="btn-light" onClick={() => set({ agenda: [...n.agenda, agendaBaru()] })}><Plus size={14} /> Tambah agenda</button>
      </Kartu>

      <Kartu judul="Pembahasan" bantuan="Catatan jalannya rapat. Isi ini tetap di notulen dan tidak ikut ke kepanitiaan.">
        <textarea className="inp" rows={8} value={n.pembahasan} onChange={(e) => set({ pembahasan: e.target.value })} />
      </Kartu>

      <Kartu judul="Keputusan rapat" bantuan="Keputusan jenis kepanitiaan bisa diterapkan otomatis menjadi kepanitiaan kegiatan (setelah notulen berstatus Final).">
        <div className="space-y-4">
          {n.keputusan.map((k, i) => (
            <KartuKeputusan key={k.id} no={i + 1} k={k} n={n} kegiatan={kegiatan} docId={docId} busyId={busyId}
              onUbah={(patch) => set({ keputusan: n.keputusan.map((x) => (x.id === k.id ? { ...x, ...patch } : x)) })}
              onGanti={(baru) => set({ keputusan: n.keputusan.map((x) => (x.id === k.id ? baru : x)) })}
              onHapus={async () => { if (!k.diterapkan || await tanya('Keputusan ini sudah diterapkan. Menghapusnya TIDAK menghapus kepanitiaan yang sudah dibuat. Lanjut?', { ya: 'Lanjut' })) hapusItem('keputusan', k.id); }}
              onTerapkan={() => terapkan(k)} onBukaKepanitiaan={onBukaKepanitiaan} />
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-light" onClick={() => set({ keputusan: [...n.keputusan, keputusanUmum()] })}><Plus size={14} /> Keputusan umum</button>
          <button type="button" className="btn-light" onClick={() => set({ keputusan: [...n.keputusan, keputusanPanitia('baru')] })}><Plus size={14} /> Keputusan kepanitiaan</button>
        </div>
      </Kartu>

      <Kartu judul="Tindak lanjut">
        <div className="space-y-3">
          {n.tindakLanjut.map((t) => (
            <div key={t.id} className="grid grid-cols-[auto_1fr_auto] items-center gap-2 sm:grid-cols-[auto_1.6fr_1fr_auto_auto]">
              <input type="checkbox" checked={!!t.selesai} onChange={(e) => ubahItem('tindakLanjut', t.id, { selesai: e.target.checked })} aria-label="Selesai" />
              <input className="inp" placeholder="Tugas" value={t.tugas} onChange={(e) => ubahItem('tindakLanjut', t.id, { tugas: e.target.value })} />
              <input className="inp order-last col-span-3 sm:order-none sm:col-span-1" list="notulen-nama" placeholder="Penanggung jawab" value={t.pj} onChange={(e) => ubahItem('tindakLanjut', t.id, { pj: e.target.value })} />
              <input type="date" className="inp order-last col-span-3 sm:order-none sm:col-span-1" value={t.tenggat} onChange={(e) => ubahItem('tindakLanjut', t.id, { tenggat: e.target.value })} aria-label="Tenggat" />
              <button type="button" className="btn-light" onClick={() => hapusItem('tindakLanjut', t.id)} aria-label="Hapus tindak lanjut"><Trash2 size={14} /></button>
            </div>
          ))}
        </div>
        <button type="button" className="btn-light" onClick={() => set({ tindakLanjut: [...n.tindakLanjut, tindakBaru()] })}><Plus size={14} /> Tambah tindak lanjut</button>
      </Kartu>

      <Kartu judul="Rapat berikutnya (opsional)">
        <div className="grid gap-3 sm:grid-cols-3">
          <Kolom label="Tanggal"><input type="date" className="inp" value={n.berikutnya.tanggal} onChange={(e) => set({ berikutnya: { ...n.berikutnya, tanggal: e.target.value } })} /></Kolom>
          <Kolom label="Jam"><input type="time" className="inp" value={n.berikutnya.jam} onChange={(e) => set({ berikutnya: { ...n.berikutnya, jam: e.target.value } })} /></Kolom>
          <Kolom label="Tempat"><input className="inp" value={n.berikutnya.tempat} onChange={(e) => set({ berikutnya: { ...n.berikutnya, tempat: e.target.value } })} /></Kolom>
        </div>
      </Kartu>

      <Kartu judul="Status & simpan">
        <div className="grid gap-3 sm:grid-cols-2">
          <Kolom label="Status">
            <select className="inp" value={n.status} onChange={(e) => set({ status: e.target.value })}>{STATUS_NOTULEN.map((s) => <option key={s}>{s}</option>)}</select>
          </Kolom>
        </div>
        {n.status === 'Final' && <p className="text-xs text-slate-500">Notulen Final tetap bisa diedit. Keputusan kepanitiaan yang sudah diterapkan tidak berubah sendiri: klik “Terapkan ulang” untuk menggabungkan perubahan.</p>}
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="btn" onClick={simpan} disabled={busy}>{busy ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} Simpan notulen</button>
          <span className="text-sm text-slate-600">{msg}</span>
        </div>
      </Kartu>

      <Kartu judul="Bagikan notulen" bantuan="Notulen bersifat internal (hanya admin yang bisa membukanya di aplikasi). Bagikan lewat WhatsApp atau PDF bila perlu.">
        <pre className="max-h-56 overflow-auto whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-xs">{teks}</pre>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn" onClick={() => bukaWA(teks)}><MessageCircle size={14} /> Kirim lewat WhatsApp</button>
          <button type="button" className="btn-light" onClick={async () => setMsg((await salinTeks(teks)) ? 'Teks disalin ✓' : 'Gagal menyalin')}><Copy size={14} /> Salin teks</button>
        </div>
        <PilihTanda kunci="notulen" slots={[{ id: 'notulis', label: 'Notulis' }, { id: 'pimpinan', label: 'Pimpinan rapat' }]} value={pilihTanda} onChange={setPilihTanda} />
        <PdfAksi buat={async () => pdfNotulen({ profil, n, tanda: await siapkanTanda(pilihTanda) })} teks={teks} versi={versi} label="Buat PDF notulen" />
      </Kartu>
    </div>
  );
}

// ---------- Daftar ----------
export default function AdminNotulen({ awalId = '', onBukaKepanitiaan = () => {} }) {
  const [list, setList] = useState(null);
  const [kegiatan, setKegiatan] = useState([]);
  const [pengurus, setPengurus] = useState([]);
  const [profil, setProfil] = useState({ namaYayasan: 'Yayasan' });
  // Notulen yang sedang dibuka dipulihkan saat refresh. Lompatan dari Kepanitiaan (awalId) tetap diutamakan.
  const marker = useDrafAwal(KUNCI_BUKA);
  const [sel, setSelState] = useState(awalId || marker?.sel || null); // id | 'baru' | null
  const setSel = (v) => { setSelState(v); if (v) simpanDraf(KUNCI_BUKA, { sel: v }); else hapusDraf(KUNCI_BUKA); };
  const [err, setErr] = useState('');
  const [cari, setCari] = useState('');
  const [status, setStatus] = useState('Semua');
  useEffect(() => { if (awalId) simpanDraf(KUNCI_BUKA, { sel: awalId }); }, [awalId]); // lompat dari Kepanitiaan: refresh tetap di notulen ini

  const muat = useCallback(async () => {
    try {
      const s = await getDocs(query(collection(getDb(), 'notulen'), orderBy('tanggal', 'desc'), limit(100)));
      setList(s.docs.map((d) => ({ id: d.id, ...d.data() })));
      setErr('');
    } catch (e) {
      setErr(e?.code === 'permission-denied' ? 'Akses ditolak. Aturan Firestore terbaru (firestore.rules) belum dipublikasikan di Firebase Console.' : `Gagal memuat: ${e.message}`);
      setList([]);
    }
  }, []);
  const muatKegiatan = useCallback(async () => {
    try {
      const s = await getDocs(collection(getDb(), 'panitia'));
      setKegiatan(s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => String(b.tanggal || '').localeCompare(String(a.tanggal || ''))));
    } catch (e) { /* daftar kegiatan hanya pelengkap: editor tetap bisa dipakai */ }
  }, []);
  useEffect(() => {
    muat();
    muatKegiatan();
    muatProfil().then(setProfil);
    getDocs(collection(getDb(), 'board_members')).then((s) => setPengurus(s.docs.map((d) => d.data()).filter((x) => x.nama).sort((a, b) => (a.urutan || 0) - (b.urutan || 0)))).catch(() => {});
  }, [muat, muatKegiatan]);

  const tampil = useMemo(() => (list || []).filter((x) => (status === 'Semua' || x.status === status) && (!cari.trim() || String(x.judul || '').toLowerCase().includes(cari.trim().toLowerCase()))), [list, cari, status]);

  if (sel) {
    const ada = sel === 'baru' ? null : list?.find((x) => x.id === sel);
    if (sel !== 'baru' && list === null) return <div className="flex justify-center py-8"><Loader2 className="animate-spin text-brand-700" /></div>;
    if (sel !== 'baru' && !ada) {
      return (
        <div className="space-y-3 rounded-2xl bg-white p-6 text-center shadow-sm">
          <p className="text-sm text-slate-600">Notulen tidak ditemukan (mungkin sudah dihapus).</p>
          <button type="button" className="btn-light" onClick={() => setSel(null)}><ArrowLeft size={14} /> Daftar notulen</button>
        </div>
      );
    }
    return (
      <Editor key={sel} awal={ada || {}} id={ada ? ada.id : ''} profil={profil} kegiatan={kegiatan} pengurus={pengurus}
        onBack={() => setSel(null)} onSaved={muat} onKegiatanBerubah={muatKegiatan} onBukaKepanitiaan={onBukaKepanitiaan} onId={(nid) => simpanDraf(KUNCI_BUKA, { sel: nid })} />
    );
  }

  return (
    <div className="space-y-5">
      <p className="rounded-xl bg-brand-50 p-4 text-sm text-brand-900">Catat hasil rapat di sini. Keputusan <b>kepanitiaan</b> (susunan panitia dan RAB) bisa <b>diterapkan otomatis</b> menjadi kepanitiaan kegiatan lengkap dengan kas dan laporannya. Isi pembahasan tetap privat; hanya hasil keputusan yang diteruskan.</p>
      {err && <p className="rounded-xl bg-red-50 p-4 text-sm text-red-700">{err}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn" onClick={() => setSel('baru')}><Plus size={14} /> Notulen baru</button>
        <input className="inp !w-auto min-w-[10rem] flex-1" placeholder="Cari judul rapat…" value={cari} onChange={(e) => setCari(e.target.value)} />
        <select className="inp !w-auto" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter status">{['Semua', ...STATUS_NOTULEN].map((s) => <option key={s}>{s}</option>)}</select>
      </div>
      {list === null && <div className="flex justify-center py-6"><Loader2 className="animate-spin text-brand-700" /></div>}
      {list && list.length === 0 && !err && <p className="rounded-2xl bg-white p-6 text-center text-sm text-slate-500 shadow-sm">Belum ada notulen.</p>}
      {list && list.length > 0 && tampil.length === 0 && <p className="rounded-2xl bg-white p-6 text-center text-sm text-slate-500 shadow-sm">Tidak ada notulen yang cocok.</p>}
      <div className="space-y-3">
        {tampil.map((x) => {
          const r = ringkasNotulen(lengkapiNotulen(x));
          return (
            <button key={x.id} type="button" onClick={() => setSel(x.id)} className="block w-full rounded-2xl bg-white p-4 text-left shadow-sm hover:bg-slate-50">
              <p className="flex flex-wrap items-center gap-2 font-semibold">{x.judul}<span className={`rounded-full px-2 py-0.5 text-xs ${WARNA[x.status] || WARNA.Draf}`}>{x.status || 'Draf'}</span></p>
              <p className="text-sm text-slate-500">{[x.jenis, rentangTanggal(x.tanggal), x.tempat].filter(Boolean).join(' · ')}</p>
              <p className="text-xs text-slate-500">{r.hadir} hadir · {r.keputusan} keputusan{r.panitia ? ` (${r.panitiaDiterapkan}/${r.panitia} kepanitiaan diterapkan)` : ''}{r.tindak ? ` · tindak lanjut ${r.tindakSelesai}/${r.tindak}` : ''}</p>
            </button>
          );
        })}
      </div>
      {list && list.length >= 100 && <p className="text-center text-xs text-slate-500">Menampilkan 100 notulen terbaru.</p>}
    </div>
  );
}
