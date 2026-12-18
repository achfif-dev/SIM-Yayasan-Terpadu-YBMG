'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { collection, doc, getDoc, getDocs } from 'firebase/firestore';
import { AlertTriangle, ArrowDown, ArrowLeft, ArrowUp, Copy, Hash, Loader2, MessageCircle, Plus, Save, Search, Trash2 } from 'lucide-react';
import { getDb } from '../lib/firebase';
import { bukaWA, salinTeks } from '../lib/bagikan';
import { daftarAset, siapkanTanda } from '../lib/aset';
import { muatProfil } from '../lib/profil';
import { newId } from '../lib/kegiatan';
import { urutkanLembaga } from '../lib/lembaga';
import {
  BENTUK, GAYA_DAFTAR, KOP_SURAT, MAKS_BLOK, MAKS_PENANDA, MODE_NOMOR, POLA_NOMOR, RAGAM, STATUS_SURAT, TEMPLATE_SURAT,
  blokBaru, dataKopSurat, formatNomor, klonBlok, kodeDefault, kopSuratHilang, namaSurat, penandaBaru, peringatanSurat, ringkasSurat,
  isiKopDariKegiatan, suratBaru, teksSurat, terapkanTemplateSurat, validasiSurat,
} from '../lib/surat';
import { KOLEKSI_SURAT, hapusSurat, muatSurat, simpanSurat, terbitkanNomor } from '../lib/suratDb';
import DrafBanner from './DrafBanner';
import { hapusDraf, sidik, simpanDraf, tanpaMeta } from '../lib/draf';
import { useDraf, useDrafAwal } from '../lib/useDraf';
import { FONT_SURAT, cariFont } from '../lib/fontSurat';
import { FONT_ARAB } from '../lib/fontArab';
import { pdfSurat } from '../lib/pdfdoc';
import { wordSurat } from '../lib/wordDoc';
import PdfAksi from './PdfAksi';
import PilihUkuranHuruf from './PilihUkuranHuruf';
import PilihMargin from './PilihMargin';
import PilihKertas from './PilihKertas';
import { tanya } from '../lib/konfirmasi';

const WARNA = { Draf: 'bg-amber-100 text-amber-800', Final: 'bg-emerald-100 text-emerald-800' };
const Kolom = ({ label, children, penuh = false }) => (
  <div className={penuh ? 'sm:col-span-2' : ''}><label className="mb-1 block text-sm font-medium">{label}</label>{children}</div>
);
const Kartu = ({ judul, bantuan, children }) => (
  <section className="space-y-3 rounded-2xl bg-white p-5 shadow-sm">
    <div><h3 className="font-bold">{judul}</h3>{bantuan && <p className="text-sm text-slate-500">{bantuan}</p>}</div>
    {children}
  </section>
);

// ---------- Satu blok isi: paragraf / daftar / rincian ----------
function EditorBlok({ b, i, jumlah, onUbah, onHapus, onPindah }) {
  const judul = { paragraf: 'Paragraf', daftar: 'Daftar butir', rincian: 'Rincian (label : isi)' }[b.tipe] || 'Blok';
  const ubahBaris = (rid, patch) => onUbah({ baris: b.baris.map((r) => (r.id === rid ? { ...r, ...patch } : r)) });
  return (
    <div className="space-y-2 rounded-xl border p-3">
      <div className="flex items-center gap-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">{i + 1}. {judul}</span>
        <div className="ml-auto flex gap-1">
          <button type="button" className="btn-light !px-2" aria-label="Naikkan blok" disabled={i === 0} onClick={() => onPindah(-1)}><ArrowUp size={14} /></button>
          <button type="button" className="btn-light !px-2" aria-label="Turunkan blok" disabled={i === jumlah - 1} onClick={() => onPindah(1)}><ArrowDown size={14} /></button>
          <button type="button" className="btn-light !px-2 !text-red-600" aria-label="Hapus blok" onClick={onHapus}><Trash2 size={14} /></button>
        </div>
      </div>
      {b.tipe === 'paragraf' && (
        <textarea className="inp" rows={4} value={b.teks} onChange={(e) => onUbah({ teks: e.target.value })} placeholder="Tulis paragraf. Baris kosong = paragraf baru." />
      )}
      {b.tipe === 'daftar' && (
        <>
          <select className="inp sm:w-48" value={b.gaya} onChange={(e) => onUbah({ gaya: e.target.value })} aria-label="Gaya daftar">{GAYA_DAFTAR.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          <textarea className="inp" rows={4} value={b.teks} onChange={(e) => onUbah({ teks: e.target.value })} placeholder="Satu butir per baris (nomor/huruf dibuat otomatis)" />
        </>
      )}
      {b.tipe === 'rincian' && (
        <div className="space-y-2">
          {b.baris.map((r) => (
            <div key={r.id} className="grid grid-cols-[1fr_auto] gap-2 sm:grid-cols-[1fr_2fr_auto]">
              <input className="inp" placeholder="Label (mis. Nama)" value={r.label} onChange={(e) => ubahBaris(r.id, { label: e.target.value })} />
              <input className="inp order-last col-span-2 sm:order-none sm:col-span-1" placeholder="Isi (kosong = garis titik untuk diisi tangan)" value={r.nilai} onChange={(e) => ubahBaris(r.id, { nilai: e.target.value })} />
              <button type="button" className="btn-light" aria-label="Hapus baris" onClick={() => onUbah({ baris: b.baris.filter((x) => x.id !== r.id) })}><Trash2 size={14} /></button>
            </div>
          ))}
          <button type="button" className="btn-light" onClick={() => onUbah({ baris: [...b.baris, { id: newId(), label: '', nilai: '' }] })}><Plus size={14} /> Tambah baris</button>
        </div>
      )}
    </div>
  );
}

const KUNCI_BUKA = 'surat:buka'; // surat mana yang sedang dibuka (agar refresh kembali ke editor, bukan ke daftar)
const KUNCI_BARU = 'surat:baru';

function Editor({ awal, id, profil, lembaga, kegiatan = [], aset, onBack, onSaved, onId }) {
  // Draf isian editor bertahan saat refresh. Kunci per dokumen; surat baru memakai 'baru' sampai pertama kali disimpan.
  const draf = useDrafAwal(`surat:${id || 'baru'}`);
  // Keadaan awal dihitung SEKALI per pemasangan (suratBaru() memberi ID acak pada blok): dasar perbandingan "isian berubah?"
  const awalRef = useRef(null);
  // Surat lama belum punya ukuranMode → tetap 'lama' (tampilan tidak berubah); suratBaru() membawa 'otomatis'
  if (awalRef.current === null) awalRef.current = { ...suratBaru(), ...awal, ukuranMode: awal?.ukuranMode || (id ? 'lama' : 'otomatis'), marginMode: awal?.marginMode || (id ? 'lama' : 'anri') };
  const [s, setS] = useState(() => (draf?.s ? { ...awalRef.current, ...draf.s } : awalRef.current));
  const [dasar, setDasar] = useState(() => sidik(tanpaMeta(awalRef.current))); // isian tersimpan terakhir
  const [dipulihkan, setDipulihkan] = useState(!!draf?.s);
  const [docId, setDocId] = useState(id);
  const [lama, setLama] = useState(id ? awal : null); // keadaan tersimpan terakhir, untuk jejak audit "sebelum"
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [konfNomor, setKonfNomor] = useState(false); // konfirmasi terbit nomor tampil di halaman (confirm() bisa diblokir di PWA/webview)
  const kotor = sidik(tanpaMeta(s)) !== dasar;
  const { buang } = useDraf(`surat:${docId || 'baru'}`, { s: tanpaMeta(s) }, kotor);
  const buangDraf = () => { setS(awalRef.current); setDasar(sidik(tanpaMeta(awalRef.current))); setDipulihkan(false); };
  const set = (patch) => setS((p) => ({ ...p, ...patch }));
  const ttdAset = aset.filter((a) => a.jenis === 'Tanda tangan');
  const stmAset = aset.filter((a) => a.jenis === 'Stempel');

  const kop = useMemo(() => dataKopSurat(profil, s, lembaga), [profil, s, lembaga]);
  const hilang = kopSuratHilang(s, lembaga);
  const daftarLembaga = useMemo(() => urutkanLembaga(lembaga).filter((x) => x.namaLembaga && (s.kopJenis === 'unit' ? x._anak : !x._anak)), [lembaga, s.kopJenis]);
  const semuaLembaga = useMemo(() => urutkanLembaga(lembaga).filter((x) => x.namaLembaga), [lembaga]);
  const peringatan = useMemo(() => peringatanSurat(s), [s]);
  const terbit = Number(s.nomorUrut) > 0;

  const [teks, setTeks] = useState('');
  const [teksManual, setTeksManual] = useState(false);
  const teksOtomatis = useMemo(() => teksSurat({ s, kop: kop || {} }), [s, kop]);
  useEffect(() => { if (!teksManual) setTeks(teksOtomatis); }, [teksOtomatis, teksManual]);

  const pilihKop = (jenis) => {
    const patch = { kopJenis: jenis };
    if (jenis === 'yayasan' || jenis === 'tanpa' || jenis !== s.kopJenis) { patch.atasId = ''; patch.atasNama = ''; }
    if (jenis === 'panitia' && !String(s.panitiaJudul || '').trim()) patch.panitiaJudul = 'PANITIA PENYELENGGARAAN';
    set(patch);
  };

  const pilihLembaga = (lid) => {
    const l = lembaga.find((x) => x.id === lid);
    if (!l) { set({ atasId: '', atasNama: '' }); return; }
    const patch = { atasId: l.id, atasNama: l.namaLembaga };
    // Penandatangan pertama diisi dari Kepala Unit bila masih kosong (hanya saran, bisa diubah)
    if (l.kepalaUnit && !String(s.ttd?.[0]?.nama || '').trim()) {
      patch.ttd = [{ ...(s.ttd?.[0] || penandaBaru()), jabatan: `Kepala ${l.namaLembaga}`, nama: l.kepalaUnit }, ...(s.ttd || []).slice(1)];
      setMsg('Penandatangan pertama diisi dari Kepala Unit — periksa kembali.');
    }
    set(patch);
  };

  // Kop panitia: pilih kegiatan berkepanitiaan → acara, lokasi, Ketua & Sekretaris terisi (saran awal, tetap bisa diubah)
  const pilihKegiatan = (kid) => {
    const k = kegiatan.find((x) => x.id === kid);
    if (!k) { set({ kegiatanId: '' }); return; }
    set(isiKopDariKegiatan(k));
    setMsg('Kop & penandatangan terisi dari kegiatan — periksa kembali.');
  };
  // Lembaga/masjid induk pada kop panitia hanya dipakai untuk logo & alamat sekretariat
  const pilihInduk = (lid) => {
    const l = lembaga.find((x) => x.id === lid);
    set(l ? { atasId: l.id, atasNama: l.namaLembaga } : { atasId: '', atasNama: '' });
  };

  const pilihModeNomor = (mode) => {
    const patch = { nomorMode: mode };
    if (mode === 'otomatis' && !String(s.kodeSurat || '').trim()) patch.kodeSurat = kodeDefault((kop || profil).pengirim || (kop || profil).namaYayasan, s.kodeJenis);
    if (mode === 'otomatis' && !String(s.polaNomor || '').trim()) patch.polaNomor = POLA_NOMOR;
    set(patch);
  };

  const pakaiKerangka = async () => {
    if (!(await tanya('Ganti perihal, salam, kalimat pembuka, isi, dan penutup dengan kerangka ini? Isian yang sudah diketik akan hilang.', { ya: 'Ganti' }))) return;
    set(terapkanTemplateSurat(s.templateId, s, kop || {}));
    setMsg('Kerangka diterapkan — lengkapi bagian bertanda “…”.');
  };

  const ubahPenanda = (i, patch) => set({ ttd: s.ttd.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
  const ubahBlok = (bid, patch) => set({ isi: s.isi.map((b) => (b.id === bid ? { ...b, ...patch } : b)) });
  const pindahBlok = (i, arah) => {
    const j = i + arah;
    if (j < 0 || j >= s.isi.length) return;
    const baru = [...s.isi];
    [baru[i], baru[j]] = [baru[j], baru[i]];
    set({ isi: baru });
  };

  const contohNomor = formatNomor({ urut: 1, kode: s.kodeSurat, tanggal: s.tanggalSurat, pola: s.polaNomor });

  const simpan = async () => {
    const salah = validasiSurat(s);
    if (salah) { setMsg(salah); return; }
    setBusy(true);
    setMsg('');
    try {
      const data = { ...s, judul: String(s.judul || '').trim() || namaSurat(s) };
      const nid = await simpanSurat({ id: docId, data, lama });
      if (!docId) hapusDraf(KUNCI_BARU); // dokumen sudah punya ID: draf 'baru' tidak boleh muncul lagi pada "Surat baru"
      onId?.(nid);
      setDocId(nid);
      setLama({ ...data, id: nid });
      setS(data);
      setDasar(sidik(tanpaMeta(data)));
      setDipulihkan(false);
      setMsg('Tersimpan ✓');
      await onSaved();
    } catch (e) { setMsg(`Gagal: ${galatFirestore(e)}`); }
    setBusy(false);
  };

  const galatFirestore = (e) => (e?.code === 'permission-denied'
    ? 'Ditolak Firestore (permission-denied). Publikasikan ulang firestore.rules terbaru (koleksi surat & surat_nomor) di Firebase Console, lalu coba lagi.'
    : e?.message || String(e));

  // Langkah 1: periksa isian dan tampilkan konfirmasi di halaman. Langkah 2 (terbitkan) dijalankan dari tombol konfirmasi.
  const mintaTerbit = () => {
    const salah = validasiSurat(s);
    if (salah) { setKonfNomor(false); setMsg(salah); return; }
    setMsg('');
    setKonfNomor(true);
  };

  const terbitkan = async () => {
    setKonfNomor(false);
    setBusy(true);
    setMsg('Menerbitkan nomor…');
    try {
      const data = { ...s, judul: String(s.judul || '').trim() || namaSurat(s) };
      const r = await terbitkanNomor({ id: docId, data });
      const baru = { ...data, nomor: r.nomor, nomorUrut: r.urut, status: 'Final' };
      if (!docId) hapusDraf(KUNCI_BARU);
      onId?.(r.id);
      setDocId(r.id);
      setLama({ ...baru, id: r.id });
      setS(baru);
      setDasar(sidik(tanpaMeta(baru)));
      setDipulihkan(false);
      setMsg(`Nomor terbit: ${r.nomor} ✓`);
      await onSaved();
    } catch (e) { setMsg(`Gagal menerbitkan nomor: ${galatFirestore(e)}`); }
    setBusy(false);
  };

  const hapus = async () => {
    if (!docId) return;
    const peringatanNomor = terbit ? `\n\nSurat ini sudah bernomor ${s.nomor}. Nomor itu TIDAK dipakai ulang (tercatat di riwayat).` : '';
    if (!(await tanya(`Hapus surat ini? Tidak bisa dibatalkan.${peringatanNomor}`, { ya: 'Hapus' }))) return;
    try { await hapusSurat({ id: docId, lama: lama || s }); buang(); await onSaved(); onBack(); } catch (e) { setMsg(`Gagal menghapus: ${e.message}`); }
  };

  const siapkanTandaSurat = async () => {
    const salah = validasiSurat(s);
    if (salah) throw new Error(salah);
    const pilih = { stempel: s.stempelId, stempelDi: s.stempelDi || undefined, m: s.mengetahuiAktif ? s.mengetahui?.asetId : '' };
    s.ttd.slice(0, MAKS_PENANDA).forEach((x, i) => { pilih[`t${i}`] = x.asetId; });
    const r = await siapkanTanda(pilih);
    return { ttd: s.ttd.slice(0, MAKS_PENANDA).map((_, i) => r[`t${i}`] || null), mengetahui: r.m || null, stempel: r.stempel || null };
  };
  const buatPdf = async () => pdfSurat({ profil, s, lembaga, tanda: await siapkanTandaSurat() });
  const buatWord = async () => wordSurat({ profil, s, lembaga, tanda: await siapkanTandaSurat() });

  const slotStempel = [...s.ttd.slice(0, MAKS_PENANDA).map((x, i) => [String(i), `Penandatangan ${i + 1}${x.jabatan ? ` (${x.jabatan})` : ''}`]), ...(s.mengetahuiAktif ? [['m', 'Mengetahui']] : [])];
  const versi = JSON.stringify(s);

  return (
    <div className="space-y-5">
      <DrafBanner tampil={dipulihkan && kotor} onBuang={buangDraf} />
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="btn-light" onClick={onBack}><ArrowLeft size={14} /> Daftar surat</button>
        {docId && <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${WARNA[s.status] || WARNA.Draf}`}>{s.status || 'Draf'}</span>}
        {docId && <button type="button" className="btn-light ml-auto !text-red-600" onClick={hapus}><Trash2 size={14} /> Hapus</button>}
      </div>

      {(peringatan.length > 0 || hilang) && (
        <div className="space-y-1 rounded-xl bg-amber-50 p-4 text-sm text-amber-900">
          {hilang && <p className="flex items-start gap-2 font-semibold text-red-700"><AlertTriangle size={16} className="mt-0.5 shrink-0" /> {s.kopJenis === 'unit' ? 'Unit' : 'Lembaga'} untuk kop (“{s.atasNama}”) tidak ditemukan lagi. PDF tidak akan dibuat sampai Anda memilih ulang.</p>}
          {peringatan.map((w) => <p key={w} className="flex items-start gap-2"><AlertTriangle size={16} className="mt-0.5 shrink-0" /> {w}</p>)}
        </div>
      )}

      <Kartu judul="1. Jenis surat" bantuan="Pilih kerangka sebagai titik awal; seluruh isinya tetap bisa diubah, ditambah, dan dihapus.">
        <div className="grid gap-3 sm:grid-cols-2">
          <Kolom label="Ragam"><select className="inp" value={s.ragam} onChange={(e) => set({ ragam: e.target.value })}>{RAGAM.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Kolom>
          <Kolom label="Bentuk"><select className="inp" value={s.bentuk} onChange={(e) => set({ bentuk: e.target.value })}>{BENTUK.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Kolom>
          <Kolom label="Kerangka" penuh>
            <div className="flex gap-2">
              <select className="inp" value={s.templateId} onChange={(e) => set({ templateId: e.target.value })}>{TEMPLATE_SURAT.map((t) => <option key={t.id} value={t.id}>{t.nama}</option>)}</select>
              <button type="button" className="btn-light whitespace-nowrap" onClick={pakaiKerangka}>Terapkan</button>
            </div>
          </Kolom>
          {s.bentuk === 'judul' && <Kolom label="Judul surat (tampil di tengah)" penuh><input className="inp" value={s.judulSurat} onChange={(e) => set({ judulSurat: e.target.value })} placeholder="mis. SURAT TUGAS" /></Kolom>}
          <Kolom label="Judul internal (catatan di daftar, tidak tercetak)" penuh><input className="inp" value={s.judul} onChange={(e) => set({ judul: e.target.value })} placeholder="mis. Permohonan izin lokasi — Kelurahan" /></Kolom>
          <Kolom label="Status"><select className="inp" value={s.status} onChange={(e) => set({ status: e.target.value })}>{STATUS_SURAT.map((x) => <option key={x}>{x}</option>)}</select></Kolom>
        </div>
      </Kartu>

      <Kartu judul="2. Atas nama & kop">
        <div className="grid gap-3 sm:grid-cols-2">
          <Kolom label="Surat atas nama"><select className="inp" value={s.kopJenis} onChange={(e) => pilihKop(e.target.value)}>{KOP_SURAT.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Kolom>
          {(s.kopJenis === 'lembaga' || s.kopJenis === 'unit') && (
            <Kolom label={s.kopJenis === 'unit' ? 'Unit (sub unit)' : 'Lembaga'}>
              <select className="inp" value={s.atasId || ''} onChange={(e) => pilihLembaga(e.target.value)}>
                <option value="">— pilih —</option>
                {daftarLembaga.map((l) => <option key={l.id} value={l.id}>{l.namaLembaga}</option>)}
              </select>
            </Kolom>
          )}
          {s.kopJenis === 'panitia' && (
            <>
              <Kolom label="Kegiatan berkepanitiaan (isi otomatis, opsional)" penuh>
                <select className="inp" value={s.kegiatanId || ''} onChange={(e) => pilihKegiatan(e.target.value)}>
                  <option value="">— isi manual —</option>
                  {kegiatan.map((k) => <option key={k.id} value={k.id}>{k.nama}</option>)}
                </select>
              </Kolom>
              <Kolom label="Judul panitia (baris pertama kop)"><input className="inp" value={s.panitiaJudul || ''} onChange={(e) => set({ panitiaJudul: e.target.value })} placeholder="PANITIA PENYELENGGARAAN" /></Kolom>
              <Kolom label="Nama acara"><input className="inp" value={s.panitiaAcara || ''} onChange={(e) => set({ panitiaAcara: e.target.value })} placeholder="mis. Peringatan Isro' Mi'roj Nabi Muhammad SAW" /></Kolom>
              <Kolom label="Lokasi / penyelenggara" penuh><input className="inp" value={s.panitiaLokasi || ''} onChange={(e) => set({ panitiaLokasi: e.target.value })} placeholder="mis. Masjid Jami' Bahrul Muttaqin Gilipari Ujung Piring Bangkalan" /></Kolom>
              <Kolom label="Lembaga/masjid induk (logo & alamat sekretariat, opsional)">
                <select className="inp" value={s.atasId || ''} onChange={(e) => pilihInduk(e.target.value)}>
                  <option value="">— pakai logo & alamat yayasan —</option>
                  {semuaLembaga.map((l) => <option key={l.id} value={l.id}>{l.namaLembaga}</option>)}
                </select>
              </Kolom>
              <Kolom label="Teks kotak sekretariat (kosong = otomatis dari alamat & telepon)"><input className="inp" value={s.panitiaSekretariat || ''} onChange={(e) => set({ panitiaSekretariat: e.target.value })} placeholder="Sekretariat Masjid Jami' Bahrul Muttaqin. Tlp. 0852…" /></Kolom>
            </>
          )}
          <Kolom label="Jenis huruf">
            <select className="inp" value={s.fontSurat || 'bawaan'} onChange={(e) => set({ fontSurat: e.target.value })}>{FONT_SURAT.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}</select>
            <p className="mt-1 text-xs text-slate-500">{cariFont(s.fontSurat).catatan}</p>
          </Kolom>
          <Kolom label="Font tulisan Arab">
            <select className="inp" value={s.fontArab || 'amiri'} onChange={(e) => set({ fontArab: e.target.value })}>{FONT_ARAB.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}</select>
            <p className="mt-1 text-xs text-slate-500">Dipakai bila surat memuat huruf Arab. Tulisan Arab di PDF berupa gambar (tidak bisa diseleksi).</p>
          </Kolom>
          <PilihKertas d={s} set={set} />
          <PilihUkuranHuruf d={s} set={set} />
          <PilihMargin d={s} set={set} />
          {s.kopJenis !== 'tanpa' && <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" checked={s.tampilLogo !== false} onChange={(e) => set({ tampilLogo: e.target.checked })} /> Tampilkan logo di kop</label>}
        </div>
        {s.kopJenis === 'panitia' && <p className="text-xs text-slate-500">Format kop mengikuti contoh surat kepanitiaan: judul panitia, nama acara, lokasi, lalu kotak sekretariat. Penandatangan: Ketua dan Sekretaris panitia.</p>}
        {(s.kopJenis === 'lembaga' || s.kopJenis === 'unit') && <p className="text-xs text-slate-500">Alamat, telepon, dan email pada kop diambil dari data lembaga/unit (Admin → Lembaga). Bila kosong, dipakai data yayasan.</p>}
      </Kartu>

      <Kartu judul="3. Nomor, tanggal & penerima">
        <div className="grid gap-3 sm:grid-cols-2">
          <Kolom label="Nomor surat">
            <select className="inp" value={s.nomorMode} disabled={terbit} onChange={(e) => pilihModeNomor(e.target.value)}>{MODE_NOMOR.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          </Kolom>
          {s.nomorMode === 'manual' && <Kolom label="Isi nomor"><input className="inp" value={s.nomor} onChange={(e) => set({ nomor: e.target.value })} placeholder="mis. 012/YBMG/SK/XI/2026" /></Kolom>}
          {s.nomorMode === 'otomatis' && (
            <>
              <Kolom label="Kode surat"><input className="inp" value={s.kodeSurat} disabled={terbit} onChange={(e) => set({ kodeSurat: e.target.value })} placeholder="mis. YBMG/SK" /></Kolom>
              <Kolom label="Pola nomor (bukan nomor jadi — biarkan berisi {no} dst.)">
                <input className="inp" value={s.polaNomor} disabled={terbit} onChange={(e) => set({ polaNomor: e.target.value })} placeholder={POLA_NOMOR} />
                {!terbit && !String(s.polaNomor || '').includes('{no}') && (
                  <p className="mt-1 text-xs text-red-700">
                    Pola harus memuat <code>{'{no}'}</code>; nomor jadi (mis. 001/…) tidak diketik di sini, nomor dibuat otomatis dari pola ini.{' '}
                    <button type="button" className="font-semibold underline" onClick={() => set({ polaNomor: POLA_NOMOR })}>Pakai pola bawaan</button>
                    {' '}atau ganti “Nomor surat” ke <i>Ketik sendiri</i> bila ingin mengetik nomor sendiri.
                  </p>
                )}
              </Kolom>
              <div className="space-y-2 sm:col-span-2">
                <p className="text-xs text-slate-500">Pola: <code>{'{no}'}</code> urutan 3 digit, <code>{'{kode}'}</code>, <code>{'{bulan}'}</code> romawi, <code>{'{tahun}'}</code>. Urutan berjalan sendiri per kode & tahun surat. Contoh hasil: <b>{contohNomor || '—'}</b></p>
                {terbit
                  ? <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800"><Hash size={14} className="mr-1 inline" /> Nomor terbit: <b>{s.nomor}</b></p>
                  : <button type="button" className="btn" onClick={mintaTerbit} disabled={busy}>{busy ? <Loader2 size={14} className="animate-spin" /> : <Hash size={14} />} Terbitkan nomor & simpan</button>}
                {konfNomor && !terbit && (
                  <div className="space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                    <p>Terbitkan nomor sekarang? Bentuk nomor mengikuti pola di atas (urutan berikutnya untuk kode &amp; tahun ini). Nomor <b>tidak bisa ditarik kembali</b> dan surat otomatis berstatus Final.</p>
                    <div className="flex gap-2"><button type="button" className="btn" onClick={terbitkan}>Ya, terbitkan</button><button type="button" className="btn-light" onClick={() => setKonfNomor(false)}>Batal</button></div>
                  </div>
                )}
                {msg && <p role="status" className={`rounded-lg p-3 text-sm ${/^(Gagal|Ditolak)|wajib|Isi |Pilih |Tanggal|Pola|Surat resmi|Bentuk/.test(msg) ? 'bg-red-50 text-red-700' : 'bg-slate-50 text-slate-700'}`}>{msg}</p>}
              </div>
            </>
          )}
          <Kolom label="Tempat surat dibuat"><input className="inp" value={s.tempatSurat} onChange={(e) => set({ tempatSurat: e.target.value })} placeholder="mis. Bangkalan" /></Kolom>
          <Kolom label="Tanggal surat"><input type="date" className="inp" value={s.tanggalSurat} disabled={terbit} onChange={(e) => set({ tanggalSurat: e.target.value })} /></Kolom>
          {s.bentuk === 'surat' && (
            <>
              <Kolom label="Lampiran (mis. 1 berkas)"><input className="inp" value={s.lampiran} onChange={(e) => set({ lampiran: e.target.value })} /></Kolom>
              <Kolom label="Perihal"><input className="inp" value={s.perihal} onChange={(e) => set({ perihal: e.target.value })} /></Kolom>
              <Kolom label="Kepada Yth. (boleh beberapa baris; kosongkan bila tanpa tujuan)" penuh><textarea className="inp" rows={3} value={s.kepada} onChange={(e) => set({ kepada: e.target.value })} placeholder={'Bapak H. Ahmad\nKetua RW 03'} /></Kolom>
              <Kolom label="Tempat tujuan"><input className="inp" value={s.tempatTujuan} onChange={(e) => set({ tempatTujuan: e.target.value })} /></Kolom>
            </>
          )}
        </div>
        {terbit && <p className="text-xs text-slate-500">Tanggal dan pola dikunci karena nomor sudah terbit (nomor memuat bulan & tahun).</p>}
      </Kartu>

      <Kartu judul="4. Isi surat" bantuan="Susun isi dari blok: paragraf, daftar butir, dan rincian (label : isi). Urutkan dengan panah.">
        <div className="grid gap-3 sm:grid-cols-2">
          <Kolom label="Salam pembuka (kosongkan bila tidak perlu)" penuh><input className="inp" value={s.salamPembuka} onChange={(e) => set({ salamPembuka: e.target.value })} /></Kolom>
          <Kolom label="Kalimat pembuka" penuh><textarea className="inp" rows={3} value={s.pembuka} onChange={(e) => set({ pembuka: e.target.value })} /></Kolom>
        </div>
        <div className="space-y-2">
          {s.isi.map((b, i) => (
            <EditorBlok key={b.id} b={b} i={i} jumlah={s.isi.length}
              onUbah={(patch) => ubahBlok(b.id, patch)}
              onHapus={() => set({ isi: s.isi.filter((x) => x.id !== b.id) })}
              onPindah={(arah) => pindahBlok(i, arah)} />
          ))}
          {s.isi.length === 0 && <p className="text-sm text-slate-500">Belum ada blok isi.</p>}
          {s.isi.length < MAKS_BLOK && (
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn-light" onClick={() => set({ isi: [...s.isi, blokBaru('paragraf')] })}><Plus size={14} /> Paragraf</button>
              <button type="button" className="btn-light" onClick={() => set({ isi: [...s.isi, blokBaru('daftar')] })}><Plus size={14} /> Daftar butir</button>
              <button type="button" className="btn-light" onClick={() => set({ isi: [...s.isi, blokBaru('rincian')] })}><Plus size={14} /> Rincian</button>
            </div>
          )}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Kolom label="Kalimat penutup" penuh><textarea className="inp" rows={3} value={s.penutup} onChange={(e) => set({ penutup: e.target.value })} /></Kolom>
          <Kolom label="Salam penutup" penuh><input className="inp" value={s.salamPenutup} onChange={(e) => set({ salamPenutup: e.target.value })} /></Kolom>
        </div>
      </Kartu>

      <Kartu judul="5. Penandatangan, stempel & tembusan">
        {s.ttd.map((x, i) => (
          <div key={x.id} className="space-y-2 rounded-xl border p-3">
            <div className="grid gap-2 sm:grid-cols-2">
              <input className="inp" placeholder="Jabatan (mis. Ketua)" value={x.jabatan} onChange={(e) => ubahPenanda(i, { jabatan: e.target.value })} />
              <input className="inp" placeholder="Nama" value={x.nama} onChange={(e) => ubahPenanda(i, { nama: e.target.value })} />
            </div>
            <div className="flex gap-2">
              <select className="inp" value={x.asetId} onChange={(e) => ubahPenanda(i, { asetId: e.target.value, ...(!x.nama && ttdAset.find((a) => a.id === e.target.value)?.nama ? { nama: ttdAset.find((a) => a.id === e.target.value).nama } : {}) })}>
                <option value="">Tanpa tanda tangan (untuk tanda tangan basah)</option>
                {ttdAset.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
              </select>
              <button type="button" className="btn-light" aria-label="Hapus penandatangan" onClick={() => set({ ttd: s.ttd.filter((_, j) => j !== i), stempelDi: '0' })}><Trash2 size={14} /></button>
            </div>
          </div>
        ))}
        {s.ttd.length < MAKS_PENANDA && <button type="button" className="btn-light" onClick={() => set({ ttd: [...s.ttd, penandaBaru()] })}><Plus size={14} /> Tambah penandatangan</button>}
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!s.mengetahuiAktif} onChange={(e) => set({ mengetahuiAktif: e.target.checked })} /> Ada pihak yang “Mengetahui”</label>
        {s.mengetahuiAktif && (
          <div className="space-y-2 rounded-xl border p-3">
            <div className="grid gap-2 sm:grid-cols-2">
              <input className="inp" placeholder="Jabatan" value={s.mengetahui.jabatan} onChange={(e) => set({ mengetahui: { ...s.mengetahui, jabatan: e.target.value } })} />
              <input className="inp" placeholder="Nama" value={s.mengetahui.nama} onChange={(e) => set({ mengetahui: { ...s.mengetahui, nama: e.target.value } })} />
            </div>
            <select className="inp" value={s.mengetahui.asetId} onChange={(e) => set({ mengetahui: { ...s.mengetahui, asetId: e.target.value } })}>
              <option value="">Tanpa tanda tangan</option>{ttdAset.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
            </select>
          </div>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <Kolom label="Stempel">
            <select className="inp" value={s.stempelId} onChange={(e) => set({ stempelId: e.target.value })}><option value="">Tanpa stempel</option>{stmAset.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}</select>
          </Kolom>
          {s.stempelId && (
            <Kolom label="Pasang stempel di">
              <select className="inp" value={s.stempelDi} onChange={(e) => set({ stempelDi: e.target.value })}>{slotStempel.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
            </Kolom>
          )}
        </div>
        {aset.length === 0 && <p className="text-xs text-slate-500">Belum ada tanda tangan/stempel tersimpan — tambahkan lewat menu <b>Tanda Tangan & Stempel</b>.</p>}
        <Kolom label="Tembusan (satu per baris, opsional)"><textarea className="inp" rows={3} value={s.tembusan} onChange={(e) => set({ tembusan: e.target.value })} /></Kolom>
      </Kartu>

      <section className="space-y-3 rounded-2xl bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="btn" onClick={simpan} disabled={busy}>{busy ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} Simpan surat</button>
          <span className="text-sm text-slate-500">{msg}</span>
        </div>
        <h3 className="font-bold">Bagikan</h3>
        <textarea className="inp font-mono text-xs" rows={12} value={teks} onChange={(e) => { setTeksManual(true); setTeks(e.target.value); }} />
        <p className="text-xs text-slate-500">
          Teks WhatsApp ini boleh diubah.
          {teksManual && <> <button type="button" className="underline" onClick={() => setTeksManual(false)}>Kembalikan otomatis</button></>}
        </p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn" onClick={() => bukaWA(teks)}><MessageCircle size={14} /> Kirim lewat WhatsApp</button>
          <button type="button" className="btn-light" onClick={async () => setMsg((await salinTeks(teks)) ? 'Teks disalin ✓' : 'Gagal menyalin')}><Copy size={14} /> Salin teks</button>
        </div>
        <PdfAksi buat={buatPdf} buatWord={buatWord} teks={teks} versi={versi} label="Buat PDF surat" />
        {s.nomorMode === 'otomatis' && !terbit && <p className="text-xs text-slate-500">PDF dari surat yang belum diterbitkan belum memuat nomor. Tekan <b>Terbitkan nomor & simpan</b> dulu bila surat siap dikirim.</p>}
      </section>
    </div>
  );
}

export default function AdminSurat() {
  const [list, setList] = useState(null);
  const [terakhir, setTerakhir] = useState(null);
  const [habis, setHabis] = useState(true);
  const [muatLagi, setMuatLagi] = useState(false);
  const [lembaga, setLembaga] = useState([]);
  const [kegiatan, setKegiatan] = useState([]);
  const [aset, setAset] = useState([]);
  const [profil, setProfil] = useState({ namaYayasan: 'Yayasan' });
  // Surat yang sedang dibuka dipulihkan saat refresh: surat baru langsung (draf isinya dipulihkan Editor), surat lama dibaca ulang dari Firestore.
  const marker = useDrafAwal(KUNCI_BUKA);
  const [edit, setEdit] = useState(() => (marker && marker.id === '' ? { id: '', data: suratBaru() } : null)); // { id, data }
  const [memulihkan, setMemulihkan] = useState(!!marker?.id);
  const [err, setErr] = useState('');
  const [cari, setCari] = useState('');
  const [status, setStatus] = useState('');
  const buka = (e) => { setEdit(e); if (e) simpanDraf(KUNCI_BUKA, { id: e.id }); else hapusDraf(KUNCI_BUKA); };

  useEffect(() => {
    if (!marker?.id) return undefined;
    let batal = false;
    getDoc(doc(getDb(), KOLEKSI_SURAT, marker.id))
      .then((snap) => {
        if (batal) return;
        if (snap.exists()) setEdit({ id: snap.id, data: { id: snap.id, ...snap.data() } });
        else hapusDraf(KUNCI_BUKA); // surat sudah dihapus
      })
      .catch(() => {}) // offline / ditolak: tampilkan daftar biasa
      .finally(() => { if (!batal) setMemulihkan(false); });
    return () => { batal = true; };
  }, [marker]);

  const muat = useCallback(async () => {
    try {
      const r = await muatSurat();
      setList(r.items);
      setTerakhir(r.terakhir);
      setHabis(r.habis);
      setErr('');
    } catch (e) { setList([]); setErr(e?.code === 'permission-denied' ? 'Akses ditolak. Aturan Firestore terbaru (firestore.rules: koleksi surat dan surat_nomor) belum dipublikasikan di Firebase Console.' : `Gagal memuat: ${e.message}`); }
  }, []);

  const lebihLama = async () => {
    setMuatLagi(true);
    try {
      const r = await muatSurat(terakhir);
      setList((l) => [...(l || []), ...r.items]);
      setTerakhir(r.terakhir || terakhir);
      setHabis(r.habis);
    } catch (e) { setErr(`Gagal memuat: ${e.message}`); }
    setMuatLagi(false);
  };

  useEffect(() => {
    muat();
    muatProfil().then(setProfil);
    getDocs(collection(getDb(), 'institutions')).then((q) => setLembaga(q.docs.map((d) => ({ id: d.id, ...d.data() })))).catch(() => {});
    getDocs(collection(getDb(), 'panitia')).then((q) => setKegiatan(q.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => String(b.tanggal || '').localeCompare(String(a.tanggal || ''))))).catch(() => {});
    daftarAset().then(setAset).catch(() => {});
  }, [muat]);

  const tampil = useMemo(() => {
    const k = cari.trim().toLowerCase();
    return (list || []).filter((x) => (!status || (x.status || 'Draf') === status)
      && (!k || [x.judul, x.perihal, x.judulSurat, x.nomor, x.kepada, x.atasNama].some((v) => String(v || '').toLowerCase().includes(k))));
  }, [list, cari, status]);

  if (memulihkan && !edit) return <div className="flex justify-center py-8"><Loader2 className="animate-spin text-brand-700" /></div>;
  if (edit) return <Editor key={edit.id || 'baru'} awal={edit.data} id={edit.id} profil={profil} lembaga={lembaga} kegiatan={kegiatan} aset={aset} onBack={() => buka(null)} onSaved={muat} onId={(nid) => simpanDraf(KUNCI_BUKA, { id: nid })} />;

  const duplikat = (x) => {
    const { id: _i, createdAt: _c, createdBy: _cb, updatedAt: _u, updatedBy: _ub, nomorKunci: _nk, ...salin } = x; // eslint-disable-line no-unused-vars
    hapusDraf(KUNCI_BARU); // salinan harus tampil apa adanya, bukan draf "surat baru" yang tertinggal
    buka({
      id: '',
      data: {
        ...salin, judul: `${namaSurat(x)} (salinan)`, status: 'Draf', nomor: x.nomorMode === 'otomatis' ? '' : x.nomor || '', nomorUrut: 0,
        ttd: (x.ttd || []).map((t) => ({ ...t, id: newId() })), isi: (x.isi || []).map(klonBlok),
      },
    });
  };

  return (
    <div className="space-y-5">
      <p className="rounded-xl bg-brand-50 p-4 text-sm text-brand-900">
        Buat surat <b>resmi</b> maupun <b>tidak resmi</b> atas nama <b>yayasan</b>, <b>lembaga</b>, <b>unit</b>, atau <b>panitia kegiatan</b>. Isinya bebas diatur (paragraf, daftar, rincian), nomor bisa diketik atau diberikan otomatis, dan hasilnya berupa PDF serta teks WhatsApp. Untuk undangan acara, tetap gunakan menu Undangan.
      </p>
      {err && <p className="rounded-xl bg-red-50 p-4 text-sm text-red-700">{err}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn" onClick={() => buka({ id: '', data: suratBaru() })}><Plus size={14} /> Surat baru</button>
        <div className="relative min-w-[12rem] flex-1">
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input className="inp !pl-9" placeholder="Cari nomor, perihal, penerima…" value={cari} onChange={(e) => setCari(e.target.value)} aria-label="Cari surat" />
        </div>
        <select className="inp !w-auto" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter status"><option value="">Semua status</option>{STATUS_SURAT.map((x) => <option key={x}>{x}</option>)}</select>
      </div>
      {list === null && <div className="flex justify-center py-6"><Loader2 className="animate-spin text-brand-700" /></div>}
      {list && tampil.length === 0 && !err && <p className="rounded-2xl bg-white p-6 text-center text-sm text-slate-500 shadow-sm">{list.length === 0 ? 'Belum ada surat.' : 'Tidak ada surat yang cocok.'}</p>}
      <div className="space-y-3">
        {tampil.map((x) => (
          <div key={x.id} className="flex items-center gap-3 rounded-2xl bg-white p-4 shadow-sm">
            <button type="button" className="min-w-0 flex-1 text-left" onClick={() => buka({ id: x.id, data: x })}>
              <p className="flex items-center gap-2 truncate font-semibold">
                <span className="truncate">{namaSurat(x)}</span>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${WARNA[x.status] || WARNA.Draf}`}>{x.status || 'Draf'}</span>
              </p>
              <p className="truncate text-sm text-slate-500">{[ringkasSurat(x), x.kopJenis === 'lembaga' || x.kopJenis === 'unit' ? x.atasNama : x.kopJenis === 'panitia' ? `Panitia ${x.panitiaAcara || ''}`.trim() : ''].filter(Boolean).join(' · ')}</p>
            </button>
            <button type="button" className="btn-light" onClick={() => duplikat(x)}>Duplikat</button>
          </div>
        ))}
      </div>
      {list && !habis && <div className="text-center"><button type="button" className="btn-light" onClick={lebihLama} disabled={muatLagi}>{muatLagi ? <Loader2 size={14} className="animate-spin" /> : null} Muat surat lebih lama</button></div>}
    </div>
  );
}
