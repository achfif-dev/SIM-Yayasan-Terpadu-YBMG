'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { collection, doc, getDoc, getDocs, limit, orderBy, query, serverTimestamp, startAfter, writeBatch } from 'firebase/firestore';
import { ArrowLeft, Copy, Loader2, MessageCircle, Plus, Save, Trash2 } from 'lucide-react';
import { getDb } from '../lib/firebase';
import { emailSaya, isiLog, refLog } from '../lib/audit';
import { bukaWA, salinTeks } from '../lib/bagikan';
import { daftarAset, siapkanTanda } from '../lib/aset';
import { muatProfil } from '../lib/profil';
import { newId } from '../lib/kegiatan';
import {
  FORMAT, KOP, MAKS_PENANDA, TEMPLATE, cariLembaga, dataKop, daftarPenerima, isiDariKegiatan, penandaBaru, penerimaFinal,
  ringkasUndangan, teksUndangan, terapkanTemplate, undanganBaru, validasiUndangan,
} from '../lib/undangan';
import { FONT_SURAT, cariFont } from '../lib/fontSurat';
import { FONT_ARAB } from '../lib/fontArab';
import { pdfUndangan } from '../lib/pdfdoc';
import { wordUndangan } from '../lib/wordDoc';
import { kertasAwal } from '../lib/kertas';
import PdfAksi from './PdfAksi';
import PilihUkuranHuruf from './PilihUkuranHuruf';
import PilihMargin from './PilihMargin';
import PilihKertas from './PilihKertas';
import { tanya } from '../lib/konfirmasi';
import { urutkanLembaga } from '../lib/lembaga';
import DrafBanner from './DrafBanner';
import { hapusDraf, sidik, simpanDraf, tanpaMeta } from '../lib/draf';
import { useDraf, useDrafAwal } from '../lib/useDraf';

const Kolom = ({ label, children, penuh = false }) => (
  <div className={penuh ? 'sm:col-span-2' : ''}><label className="mb-1 block text-sm font-medium">{label}</label>{children}</div>
);

const KUNCI_BUKA = 'undangan:buka'; // undangan mana yang sedang dibuka (agar refresh kembali ke editor, bukan ke daftar)
const KUNCI_BARU = 'undangan:baru';

function Editor({ awal, id, profil, kegiatan, lembaga, aset, onBack, onSaved, onId }) {
  // Draf isian editor bertahan saat refresh. Kunci per dokumen; undangan baru memakai 'baru' sampai pertama kali disimpan.
  const draf = useDrafAwal(`undangan:${id || 'baru'}`);
  // Keadaan awal dihitung SEKALI per pemasangan (undanganBaru() memberi ID acak): dasar perbandingan "isian berubah?"
  const awalRef = useRef(null);
  // Undangan lama belum punya ukuranMode → tetap 'lama' (tampilan tidak berubah); undanganBaru() membawa 'otomatis'
  if (awalRef.current === null) awalRef.current = { ...undanganBaru(), ...awal, ukuranMode: awal?.ukuranMode || (id ? 'lama' : 'otomatis'), marginMode: awal?.marginMode || (id ? 'lama' : 'anri') };
  const [u, setU] = useState(() => (draf?.u ? { ...awalRef.current, ...draf.u } : awalRef.current));
  const [dasar, setDasar] = useState(() => sidik(tanpaMeta(awalRef.current))); // isian tersimpan terakhir
  const [dipulihkan, setDipulihkan] = useState(!!draf?.u);
  const [docId, setDocId] = useState(id);
  const lamaRef = useRef(id ? awal : null); // keadaan tersimpan terakhir, untuk jejak audit "sebelum" (bukan `awal` yang basi setelah simpan)
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const kotor = sidik(tanpaMeta(u)) !== dasar;
  const { buang } = useDraf(`undangan:${docId || 'baru'}`, { u: tanpaMeta(u) }, kotor);
  const buangDraf = () => { setU(awalRef.current); setDasar(sidik(tanpaMeta(awalRef.current))); setDipulihkan(false); };
  const set = (patch) => setU((p) => ({ ...p, ...patch }));
  const ttdAset = aset.filter((a) => a.jenis === 'Tanda tangan');
  const stmAset = aset.filter((a) => a.jenis === 'Stempel');

  const kop = useMemo(() => dataKop(profil, u, lembaga), [profil, u, lembaga]);
  const penerima = useMemo(() => penerimaFinal(u), [u]);
  // Lembaga: semua entri (induk lalu sub unitnya, agar undangan lama tetap terbaca); Unit: hanya sub unit
  const daftarLembaga = useMemo(() => urutkanLembaga(lembaga).filter((x) => x.namaLembaga && (u.kopJenis !== 'unit' || x._anak)), [lembaga, u.kopJenis]);
  const [teks, setTeks] = useState('');
  const [teksManual, setTeksManual] = useState(false);
  const teksOtomatis = useMemo(() => teksUndangan({ u, kop, nama: penerima[0] }), [u, kop, penerima]);
  useEffect(() => { if (!teksManual) setTeks(teksOtomatis); }, [teksOtomatis, teksManual]);

  const pilihKegiatan = (kid) => {
    const k = kegiatan.find((x) => x.id === kid);
    if (!k) { set({ kegiatanId: '', tipe: kid === '' ? 'kegiatan' : u.tipe }); return; }
    set(isiDariKegiatan(k));
    setMsg('Isian terisi dari kegiatan — silakan periksa dan ubah bila perlu.');
  };

  const pakaiKerangka = async () => {
    if (!(await tanya('Ganti perihal, kalimat pembuka, dan penutup dengan kerangka ini?', { ya: 'Ganti' }))) return;
    set(terapkanTemplate(u.templateId, u));
  };

  const ubahPenanda = (i, patch) => set({ ttd: u.ttd.map((s, j) => (j === i ? { ...s, ...patch } : s)) });

  const simpan = async () => {
    const salah = validasiUndangan(u);
    if (salah) { setMsg(salah); return; }
    setBusy(true);
    setMsg('');
    try {
      // Metadata server dibuang dulu: Timestamp yang melewati JSON.stringify berubah menjadi objek biasa {seconds, nanoseconds},
      // sehingga createdAt dokumen lama rusak saat undangan disimpan ulang.
      const { id: _id, createdAt: _ca, createdBy: _cb, updatedAt: _ua, updatedBy: _ub, ...isiUndangan } = u; // eslint-disable-line no-unused-vars
      const data = JSON.parse(JSON.stringify({ ...isiUndangan, judul: String(u.judul || '').trim() || `Undangan ${u.acara}` }));
      // Perubahan dan jejak audit ditulis dalam SATU batch (tidak ada perubahan tanpa jejak)
      const db = getDb();
      const me = emailSaya();
      const ref = docId ? doc(db, 'undangan', docId) : doc(collection(db, 'undangan'));
      const ringkas = (x) => ({ judul: x.judul || '', acara: x.acara || '', tanggal: x.tanggal || '', format: x.format || '', kop: x.kopJenis || '' });
      const b = writeBatch(db);
      if (docId) b.update(ref, { ...data, updatedAt: serverTimestamp(), updatedBy: me });
      else b.set(ref, { ...data, createdAt: serverTimestamp(), createdBy: me, updatedAt: serverTimestamp(), updatedBy: me });
      b.set(refLog(), isiLog({ koleksi: 'undangan', aksi: docId ? 'ubah' : 'tambah', docId: ref.id, sebelum: docId && lamaRef.current ? ringkas(lamaRef.current) : null, sesudah: ringkas(data), sumber: 'undangan' }));
      await b.commit();
      lamaRef.current = data;
      if (!docId) { hapusDraf(KUNCI_BARU); onId?.(ref.id); setDocId(ref.id); } // ID baru: draf 'baru' tidak boleh muncul lagi pada "Undangan baru"
      setDasar(sidik(tanpaMeta(u)));
      setDipulihkan(false);
      setMsg('Tersimpan ✓');
      await onSaved();
    } catch (e) { setMsg(`Gagal: ${e.message}`); }
    setBusy(false);
  };

  const hapus = async () => {
    if (!docId || !(await tanya('Hapus undangan ini? Tidak bisa dibatalkan.', { ya: 'Hapus' }))) return;
    try {
      const db = getDb();
      const b = writeBatch(db);
      b.delete(doc(db, 'undangan', docId));
      b.set(refLog(), isiLog({ koleksi: 'undangan', aksi: 'hapus', docId, sebelum: { judul: u.judul || '', acara: u.acara || '', tanggal: u.tanggal || '' }, sumber: 'undangan' }));
      await b.commit();
      buang();
      await onSaved(); onBack();
    } catch (e) { setMsg(`Gagal menghapus: ${e.message}`); }
  };

  const siapkanTandaUndangan = async () => {
    const salah = validasiUndangan(u);
    if (salah) throw new Error(salah);
    const pilih = { stempel: u.stempelId, stempelDi: u.stempelDi || undefined, m: u.mengetahuiAktif ? u.mengetahui?.asetId : '' };
    u.ttd.slice(0, MAKS_PENANDA).forEach((s, i) => { pilih[`t${i}`] = s.asetId; });
    const r = await siapkanTanda(pilih);
    return { ttd: u.ttd.slice(0, MAKS_PENANDA).map((_, i) => r[`t${i}`] || null), mengetahui: r.m || null, stempel: r.stempel || null };
  };
  const buatPdf = async () => pdfUndangan({ profil, u, lembaga, tanda: await siapkanTandaUndangan() });
  const buatWord = async () => wordUndangan({ profil, u, lembaga, tanda: await siapkanTandaUndangan() });

  const slotStempel = [...u.ttd.slice(0, MAKS_PENANDA).map((s, i) => [String(i), `Penandatangan ${i + 1}${s.jabatan ? ` (${s.jabatan})` : ''}`]), ...(u.mengetahuiAktif ? [['m', 'Mengetahui']] : [])];
  const versi = JSON.stringify(u);

  return (
    <div className="space-y-5">
      <DrafBanner tampil={dipulihkan && kotor} onBuang={buangDraf} />
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="btn-light" onClick={onBack}><ArrowLeft size={14} /> Daftar undangan</button>
        {docId && <button type="button" className="btn-light ml-auto !text-red-600" onClick={hapus}><Trash2 size={14} /> Hapus</button>}
      </div>

      <section className="space-y-3 rounded-2xl bg-white p-5 shadow-sm">
        <h3 className="font-bold">1. Jenis undangan</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <Kolom label="Terkait">
            <select className="inp" value={u.tipe} onChange={(e) => set({ tipe: e.target.value, ...(e.target.value === 'umum' ? { kegiatanId: '', kegiatanNama: '', kopJenis: u.kopJenis === 'panitia' ? 'yayasan' : u.kopJenis } : {}) })}>
              <option value="umum">Undangan umum (tanpa kepanitiaan)</option>
              <option value="kegiatan">Kegiatan yang punya kepanitiaan</option>
            </select>
          </Kolom>
          {u.tipe === 'kegiatan' && (
            <Kolom label="Pilih kegiatan">
              <select className="inp" value={u.kegiatanId} onChange={(e) => pilihKegiatan(e.target.value)}>
                <option value="">— pilih —</option>
                {kegiatan.map((k) => <option key={k.id} value={k.id}>{k.nama}</option>)}
              </select>
            </Kolom>
          )}
          <Kolom label="Kerangka kalimat" penuh>
            <div className="flex gap-2">
              <select className="inp" value={u.templateId} onChange={(e) => set({ templateId: e.target.value })}>{TEMPLATE.map((t) => <option key={t.id} value={t.id}>{t.nama}</option>)}</select>
              <button type="button" className="btn-light whitespace-nowrap" onClick={pakaiKerangka}>Terapkan</button>
            </div>
          </Kolom>
          <Kolom label="Judul (catatan internal di daftar)" penuh><input className="inp" value={u.judul} onChange={(e) => set({ judul: e.target.value })} placeholder="mis. Undangan Maulid 1448 H — tokoh masyarakat" /></Kolom>
        </div>
        {msg && <p className="text-sm text-slate-600">{msg}</p>}
      </section>

      <section className="space-y-3 rounded-2xl bg-white p-5 shadow-sm">
        <h3 className="font-bold">2. Tampilan & kop</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <Kolom label="Bentuk"><select className="inp" value={u.format} onChange={(e) => set({ format: e.target.value, ukuranKertas: kertasAwal(e.target.value === 'kartu') })}>{FORMAT.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Kolom>
          <Kolom label="Jenis huruf">
            <select className="inp" value={u.fontSurat || 'bawaan'} onChange={(e) => set({ fontSurat: e.target.value })}>{FONT_SURAT.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}</select>
            <p className="mt-1 text-xs text-slate-500">{cariFont(u.fontSurat).catatan}</p>
          </Kolom>
          <Kolom label="Font tulisan Arab">
            <select className="inp" value={u.fontArab || 'amiri'} onChange={(e) => set({ fontArab: e.target.value })}>{FONT_ARAB.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}</select>
            <p className="mt-1 text-xs text-slate-500">Dipakai bila surat memuat huruf Arab. Tulisan Arab di PDF berupa gambar (tidak bisa diseleksi).</p>
          </Kolom>
          <Kolom label="Kop atas nama">
            <select className="inp" value={u.kopJenis} onChange={(e) => set({ kopJenis: e.target.value, atasId: '', atasNama: '' })}>{KOP.filter(([v]) => v !== 'panitia' || u.tipe === 'kegiatan').map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          </Kolom>
          {(u.kopJenis === 'lembaga' || u.kopJenis === 'unit') && (
            <Kolom label={u.kopJenis === 'unit' ? 'Unit (sub unit)' : 'Lembaga'}>
              {/* Disimpan lewat ID (tahan ganti nama); undangan lama yang hanya punya nama tetap terpilih lewat pencocokan nama */}
              <select className="inp" value={cariLembaga(u, lembaga)?.id || ''} onChange={(e) => { const l = lembaga.find((x) => x.id === e.target.value); set({ atasId: l?.id || '', atasNama: l?.namaLembaga || '' }); }}>
                <option value="">— pilih —</option>
                {daftarLembaga.map((l) => <option key={l.id} value={l.id}>{l._anak ? `— ${l.namaLembaga}` : l.namaLembaga}</option>)}
              </select>
            </Kolom>
          )}
          <PilihKertas d={u} set={set} kartu={u.format === 'kartu'} />
          <PilihUkuranHuruf d={u} set={set} kartu={u.format === 'kartu'} />
          {u.format !== 'kartu' && <PilihMargin d={u} set={set} />}
          <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" checked={u.tampilLogo !== false} onChange={(e) => set({ tampilLogo: e.target.checked })} /> Tampilkan logo di kop</label>
        </div>
        {u.format === 'kartu' && <p className="text-xs text-slate-500">Kartu cocok untuk isi singkat. Bila teksnya panjang, pakai bentuk surat resmi.</p>}
      </section>

      <section className="space-y-3 rounded-2xl bg-white p-5 shadow-sm">
        <h3 className="font-bold">3. Surat & penerima</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <Kolom label="Nomor surat (kosongkan bila tidak ada)"><input className="inp" value={u.nomor} onChange={(e) => set({ nomor: e.target.value })} placeholder="mis. 012/PNT-MLD/XI/2026" /></Kolom>
          <Kolom label="Lampiran"><input className="inp" value={u.lampiran} onChange={(e) => set({ lampiran: e.target.value })} placeholder="mis. 1 berkas / -" /></Kolom>
          <Kolom label="Perihal" penuh><input className="inp" value={u.perihal} onChange={(e) => set({ perihal: e.target.value })} /></Kolom>
          <Kolom label="Tempat surat dibuat"><input className="inp" value={u.tempatSurat} onChange={(e) => set({ tempatSurat: e.target.value })} placeholder="mis. Bangkalan" /></Kolom>
          <Kolom label="Tanggal surat"><input type="date" className="inp" value={u.tanggalSurat} onChange={(e) => set({ tanggalSurat: e.target.value })} /></Kolom>
          <Kolom label="Penerima">
            <select className="inp" value={u.penerimaMode} onChange={(e) => set({ penerimaMode: e.target.value })}>
              <option value="satu">Satu sebutan (mis. Bapak/Ibu/Saudara/i)</option>
              <option value="daftar">Daftar nama (satu halaman per penerima)</option>
            </select>
          </Kolom>
          <Kolom label="Tempat tujuan"><input className="inp" value={u.tempatTujuan} onChange={(e) => set({ tempatTujuan: e.target.value })} /></Kolom>
          {u.penerimaMode === 'satu'
            ? <Kolom label="Kepada Yth." penuh><input className="inp" value={u.kepada} onChange={(e) => set({ kepada: e.target.value })} /></Kolom>
            : <Kolom label={`Daftar penerima — satu nama per baris (${daftarPenerima(u.penerimaDaftar).length} nama)`} penuh><textarea className="inp" rows={5} value={u.penerimaDaftar} onChange={(e) => set({ penerimaDaftar: e.target.value })} placeholder={'Bapak H. Ahmad\nIbu Hj. Fatimah\nKetua RW 03'} /></Kolom>}
        </div>
      </section>

      <section className="space-y-3 rounded-2xl bg-white p-5 shadow-sm">
        <h3 className="font-bold">4. Isi undangan</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <Kolom label="Salam pembuka" penuh><input className="inp" value={u.salamPembuka} onChange={(e) => set({ salamPembuka: e.target.value })} /></Kolom>
          <Kolom label="Kalimat pembuka" penuh><textarea className="inp" rows={4} value={u.pembuka} onChange={(e) => set({ pembuka: e.target.value })} /></Kolom>
          <Kolom label="Nama acara" penuh><input className="inp" value={u.acara} onChange={(e) => set({ acara: e.target.value })} /></Kolom>
          <Kolom label="Tanggal"><input type="date" className="inp" value={u.tanggal} onChange={(e) => set({ tanggal: e.target.value })} /></Kolom>
          <Kolom label="Sampai tanggal (bila lebih dari sehari)"><input type="date" className="inp" value={u.tanggalSelesai} onChange={(e) => set({ tanggalSelesai: e.target.value })} /></Kolom>
          <Kolom label="Jam mulai"><input type="time" className="inp" value={u.jamMulai} onChange={(e) => set({ jamMulai: e.target.value })} /></Kolom>
          <Kolom label="Jam selesai (kosong = sampai selesai)"><input type="time" className="inp" value={u.jamSelesai} onChange={(e) => set({ jamSelesai: e.target.value })} /></Kolom>
          <Kolom label="Zona waktu"><select className="inp" value={u.zona} onChange={(e) => set({ zona: e.target.value })}>{['WIB', 'WITA', 'WIT'].map((z) => <option key={z}>{z}</option>)}</select></Kolom>
          <Kolom label="Tempat"><input className="inp" value={u.tempat} onChange={(e) => set({ tempat: e.target.value })} /></Kolom>
        </div>
        <div className="space-y-2">
          <p className="text-sm font-medium">Rincian tambahan (mis. Pakaian, Dresscode, Narahubung)</p>
          {u.rincian.map((r, i) => (
            <div key={r.id} className="grid grid-cols-[1fr_auto] gap-2 sm:grid-cols-[1fr_2fr_auto]">
              <input className="inp" placeholder="Judul" value={r.label} onChange={(e) => set({ rincian: u.rincian.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })} />
              <input className="inp order-last col-span-2 sm:order-none sm:col-span-1" placeholder="Isi" value={r.nilai} onChange={(e) => set({ rincian: u.rincian.map((x, j) => (j === i ? { ...x, nilai: e.target.value } : x)) })} />
              <button type="button" className="btn-light" aria-label="Hapus baris" onClick={() => set({ rincian: u.rincian.filter((_, j) => j !== i) })}><Trash2 size={14} /></button>
            </div>
          ))}
          <button type="button" className="btn-light" onClick={() => set({ rincian: [...u.rincian, { id: newId(), label: '', nilai: '' }] })}><Plus size={14} /> Tambah rincian</button>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Kolom label="Kalimat penutup" penuh><textarea className="inp" rows={3} value={u.penutup} onChange={(e) => set({ penutup: e.target.value })} /></Kolom>
          <Kolom label="Salam penutup" penuh><input className="inp" value={u.salamPenutup} onChange={(e) => set({ salamPenutup: e.target.value })} /></Kolom>
        </div>
      </section>

      <section className="space-y-3 rounded-2xl bg-white p-5 shadow-sm">
        <h3 className="font-bold">5. Penandatangan, stempel & tembusan</h3>
        {u.ttd.map((s, i) => (
          <div key={s.id} className="space-y-2 rounded-xl border p-3">
            <div className="grid gap-2 sm:grid-cols-2">
              <input className="inp" placeholder="Jabatan (mis. Ketua Panitia)" value={s.jabatan} onChange={(e) => ubahPenanda(i, { jabatan: e.target.value })} />
              <input className="inp" placeholder="Nama" value={s.nama} onChange={(e) => ubahPenanda(i, { nama: e.target.value })} />
            </div>
            <div className="flex gap-2">
              <select className="inp" value={s.asetId} onChange={(e) => ubahPenanda(i, { asetId: e.target.value, ...(!s.nama && ttdAset.find((a) => a.id === e.target.value)?.nama ? { nama: ttdAset.find((a) => a.id === e.target.value).nama } : {}) })}>
                <option value="">Tanpa tanda tangan (untuk tanda tangan basah)</option>
                {ttdAset.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
              </select>
              <button type="button" className="btn-light" aria-label="Hapus penandatangan" onClick={() => set({ ttd: u.ttd.filter((_, j) => j !== i), stempelDi: '0' })}><Trash2 size={14} /></button>
            </div>
          </div>
        ))}
        {u.ttd.length < MAKS_PENANDA && <button type="button" className="btn-light" onClick={() => set({ ttd: [...u.ttd, penandaBaru()] })}><Plus size={14} /> Tambah penandatangan</button>}
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={u.mengetahuiAktif} onChange={(e) => set({ mengetahuiAktif: e.target.checked })} /> Ada pihak yang “Mengetahui”</label>
        {u.mengetahuiAktif && (
          <div className="space-y-2 rounded-xl border p-3">
            <div className="grid gap-2 sm:grid-cols-2">
              <input className="inp" placeholder="Jabatan" value={u.mengetahui.jabatan} onChange={(e) => set({ mengetahui: { ...u.mengetahui, jabatan: e.target.value } })} />
              <input className="inp" placeholder="Nama" value={u.mengetahui.nama} onChange={(e) => set({ mengetahui: { ...u.mengetahui, nama: e.target.value } })} />
            </div>
            <select className="inp" value={u.mengetahui.asetId} onChange={(e) => set({ mengetahui: { ...u.mengetahui, asetId: e.target.value } })}>
              <option value="">Tanpa tanda tangan</option>{ttdAset.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
            </select>
          </div>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <Kolom label="Stempel">
            <select className="inp" value={u.stempelId} onChange={(e) => set({ stempelId: e.target.value })}><option value="">Tanpa stempel</option>{stmAset.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}</select>
          </Kolom>
          {u.stempelId && (
            <Kolom label="Pasang stempel di">
              <select className="inp" value={u.stempelDi} onChange={(e) => set({ stempelDi: e.target.value })}>{slotStempel.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
            </Kolom>
          )}
        </div>
        {aset.length === 0 && <p className="text-xs text-slate-500">Belum ada tanda tangan/stempel tersimpan — tambahkan lewat menu <b>Tanda Tangan & Stempel</b>.</p>}
        {u.format === 'surat' && <Kolom label="Tembusan (satu per baris, opsional)"><textarea className="inp" rows={3} value={u.tembusan} onChange={(e) => set({ tembusan: e.target.value })} /></Kolom>}
      </section>

      <section className="space-y-3 rounded-2xl bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="btn" onClick={simpan} disabled={busy}>{busy ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} Simpan undangan</button>
          <span className="text-sm text-slate-500">{msg}</span>
        </div>
        <h3 className="font-bold">Bagikan</h3>
        <textarea className="inp font-mono text-xs" rows={12} value={teks} onChange={(e) => { setTeksManual(true); setTeks(e.target.value); }} />
        <p className="text-xs text-slate-500">
          Teks WhatsApp ini contoh untuk penerima pertama{penerima.length > 1 ? ` (${penerima[0]})` : ''} dan boleh diubah.
          {teksManual && <> <button type="button" className="underline" onClick={() => setTeksManual(false)}>Kembalikan otomatis</button></>}
        </p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn" onClick={() => bukaWA(teks)}><MessageCircle size={14} /> Kirim lewat WhatsApp</button>
          <button type="button" className="btn-light" onClick={async () => setMsg((await salinTeks(teks)) ? 'Teks disalin ✓' : 'Gagal menyalin')}><Copy size={14} /> Salin teks</button>
        </div>
        <PdfAksi buat={buatPdf} buatWord={buatWord} teks={teks} versi={versi} label={penerima.length > 1 ? `Buat PDF (${penerima.length} penerima)` : 'Buat PDF undangan'} />
      </section>
    </div>
  );
}

export default function AdminUndangan() {
  const [list, setList] = useState(null);
  const [kegiatan, setKegiatan] = useState([]);
  const [lembaga, setLembaga] = useState([]);
  const [aset, setAset] = useState([]);
  const [profil, setProfil] = useState({ namaYayasan: 'Yayasan' });
  // Undangan yang sedang dibuka dipulihkan saat refresh: undangan baru langsung (draf isinya dipulihkan Editor), undangan lama dibaca ulang dari Firestore.
  const marker = useDrafAwal(KUNCI_BUKA);
  const [edit, setEdit] = useState(() => (marker && marker.id === '' ? { id: '', data: undanganBaru() } : null)); // { id, data }
  const [memulihkan, setMemulihkan] = useState(!!marker?.id);
  const [err, setErr] = useState('');
  const buka = (e) => { setEdit(e); if (e) simpanDraf(KUNCI_BUKA, { id: e.id }); else hapusDraf(KUNCI_BUKA); };

  useEffect(() => {
    if (!marker?.id) return undefined;
    let batal = false;
    getDoc(doc(getDb(), 'undangan', marker.id))
      .then((snap) => {
        if (batal) return;
        if (snap.exists()) setEdit({ id: snap.id, data: { id: snap.id, ...snap.data() } });
        else hapusDraf(KUNCI_BUKA); // undangan sudah dihapus
      })
      .catch(() => {}) // offline / ditolak: tampilkan daftar biasa
      .finally(() => { if (!batal) setMemulihkan(false); });
    return () => { batal = true; };
  }, [marker]);

  const [terakhir, setTerakhir] = useState(null);
  const [habis, setHabis] = useState(true);
  const [muatLagi, setMuatLagi] = useState(false);
  const HALAMAN = 40; // baca per halaman (hemat kuota baca Spark); urut tanggal acara terbaru
  const ambil = (setelah) => getDocs(setelah
    ? query(collection(getDb(), 'undangan'), orderBy('tanggal', 'desc'), startAfter(setelah), limit(HALAMAN))
    : query(collection(getDb(), 'undangan'), orderBy('tanggal', 'desc'), limit(HALAMAN)));

  const muat = useCallback(async () => {
    try {
      const s = await getDocs(query(collection(getDb(), 'undangan'), orderBy('tanggal', 'desc'), limit(40)));
      setList(s.docs.map((d) => ({ id: d.id, ...d.data() })));
      setTerakhir(s.docs[s.docs.length - 1] || null);
      setHabis(s.docs.length < 40);
      setErr('');
    } catch (e) { setList([]); setErr(e?.code === 'permission-denied' ? 'Akses ditolak. Aturan Firestore terbaru (firestore.rules, koleksi undangan) belum dipublikasikan di Firebase Console.' : `Gagal memuat: ${e.message}`); }
  }, []);

  const lebihLama = async () => {
    setMuatLagi(true);
    try {
      const s = await ambil(terakhir);
      setList((l) => [...(l || []), ...s.docs.map((d) => ({ id: d.id, ...d.data() }))]);
      setTerakhir(s.docs[s.docs.length - 1] || terakhir);
      setHabis(s.docs.length < HALAMAN);
    } catch (e) { setErr(`Gagal memuat: ${e.message}`); }
    setMuatLagi(false);
  };

  useEffect(() => {
    muat();
    muatProfil().then(setProfil);
    getDocs(collection(getDb(), 'panitia')).then((s) => setKegiatan(s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => String(b.tanggal || '').localeCompare(String(a.tanggal || ''))))).catch(() => {});
    getDocs(collection(getDb(), 'institutions')).then((s) => setLembaga(s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => String(a.namaLembaga || '').localeCompare(String(b.namaLembaga || ''))))).catch(() => {});
    daftarAset().then(setAset).catch(() => {});
  }, [muat]);

  if (memulihkan && !edit) return <div className="flex justify-center py-8"><Loader2 className="animate-spin text-brand-700" /></div>;
  if (edit) return <Editor key={edit.id || 'baru'} awal={edit.data} id={edit.id} profil={profil} kegiatan={kegiatan} lembaga={lembaga} aset={aset} onBack={() => buka(null)} onSaved={muat} onId={(nid) => simpanDraf(KUNCI_BUKA, { id: nid })} />;

  return (
    <div className="space-y-5">
      <p className="rounded-xl bg-brand-50 p-4 text-sm text-brand-900">Buat undangan <b>umum</b> atau undangan <b>kegiatan berkepanitiaan</b> (data tanggal, tempat, dan penandatangan terisi dari kegiatan). Semua isian bisa diatur: kop yayasan/lembaga/panitia, kalimat, rincian, penandatangan, tanda tangan, dan stempel. Hasilnya berupa PDF dan teks WhatsApp.</p>
      {err && <p className="rounded-xl bg-red-50 p-4 text-sm text-red-700">{err}</p>}
      <button type="button" className="btn" onClick={() => buka({ id: '', data: undanganBaru() })}><Plus size={14} /> Undangan baru</button>
      {list === null && <div className="flex justify-center py-6"><Loader2 className="animate-spin text-brand-700" /></div>}
      {list && list.length === 0 && !err && <p className="rounded-2xl bg-white p-6 text-center text-sm text-slate-500 shadow-sm">Belum ada undangan.</p>}
      <div className="space-y-3">
        {list?.map((x) => (
          <div key={x.id} className="flex items-center gap-3 rounded-2xl bg-white p-4 shadow-sm">
            <button type="button" className="min-w-0 flex-1 text-left" onClick={() => buka({ id: x.id, data: x })}>
              <p className="truncate font-semibold">{x.judul || x.acara || 'Undangan'}</p>
              <p className="truncate text-sm text-slate-500">{[x.tipe === 'kegiatan' ? 'Kegiatan' : 'Umum', x.format === 'kartu' ? 'Kartu' : 'Surat', ringkasUndangan(x)].filter(Boolean).join(' · ')}</p>
            </button>
            <button type="button" className="btn-light" onClick={() => { const { id: _i, createdAt: _c, updatedAt: _u, ...salin } = x; hapusDraf(KUNCI_BARU); buka({ id: '', data: { ...salin, judul: `${x.judul || x.acara || 'Undangan'} (salinan)`, ttd: (x.ttd || []).map((s) => ({ ...s, id: newId() })) } }); }}>Duplikat</button>
          </div>
        ))}
      </div>
      {list && !habis && <div className="text-center"><button type="button" className="btn-light" onClick={lebihLama} disabled={muatLagi}>{muatLagi ? <Loader2 size={14} className="animate-spin" /> : null} Muat undangan lebih lama</button></div>}
    </div>
  );
}
