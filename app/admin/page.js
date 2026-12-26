'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import {
  addDoc, collection, deleteDoc, doc, getDoc, getDocs, limit, orderBy, query, serverTimestamp, setDoc, updateDoc, writeBatch,
} from 'firebase/firestore';
import { Building2, Landmark, Users, Wallet, LogOut, Loader2, Pencil, Trash2, Plus, Upload, Home, Paperclip, Megaphone, CalendarDays, Image as ImageIcon, BarChart3, ClipboardList, HeartHandshake, Palette, RotateCcw, ShieldCheck, DatabaseBackup, Menu, X, Mail, PenTool, FileText, BookOpen, ScrollText } from 'lucide-react';
import Link from 'next/link';
import { getAuthInstance, getDb } from '../../lib/firebase';
import { cekAdmin, isOwnerEmail, peranAdmin } from '../../lib/admin';
import { bolehTab } from '../../lib/peran';
import AdminAkses from '../../components/AdminAkses';
import AdminCadangan from '../../components/AdminCadangan';
import AdminStatistik from '../../components/AdminStatistik';
import AdminKepanitiaan from '../../components/AdminKepanitiaan';
import AdminNotulen from '../../components/AdminNotulen';
import AdminDonatur from '../../components/AdminDonatur';
import AdminUndangan from '../../components/AdminUndangan';
import AdminSurat from '../../components/AdminSurat';
import AdminAset from '../../components/AdminAset';
import { bagiBatch } from '../../lib/cadangan';
import MigrasiProgram from '../../components/MigrasiProgram';
import GiliranJumat from '../../components/GiliranJumat';
import { HARI_PEKAN, JENIS_PROGRAM, MASJID_UTAMA, STATUS_PROGRAM, WAKTU, tanggalPanjang, validasiJumat, validasiRawatib, lembagaDariProgram, perluSinkron, tertaut, SIKLUS } from '../../lib/jadwal';
import { KATEGORI_AMAL } from '../../lib/amaliyah';
import { pdfAman } from '../../lib/pengumuman';
import { uploadImage, uploadPdf, pdfAktif, PDF_MAKS_MB, deleteBukti } from '../../lib/upload';
import { BuktiField } from '../../components/Bukti';
import BagikanFoto from '../../components/BagikanFoto';
import LaporanKas from '../../components/LaporanKas';
import { DEFAULT_TAMPILAN, TAMPILAN_GROUPS, applyTheme, mergeTampilan } from '../../lib/tampilan';
import { clearCache } from '../../lib/hemat';
import DrafBanner from '../../components/DrafBanner';
import { tanya } from '../../lib/konfirmasi';
import { aturLingkup, bacaDraf, bacaTabAwal, hapusDraf, hapusSemuaDraf, sidik, simpanDraf, simpanTab } from '../../lib/draf';
import { useDraf, useDrafAwal } from '../../lib/useDraf';
import BagikanPengumuman from '../../components/BagikanPengumuman';
import { bandingkanRingkasan, simpanRingkasan } from '../../lib/ringkasan';
import { isCloudinaryOn } from '../../lib/cdn';
import { BIDANG, DANA, normBidang, normDana } from '../../lib/bidang';
import { isiLog, pilihLogHapus, refLog, refLogId, uidSaya } from '../../lib/audit';
import { JENIS_SUB, USAHA_DI, blokirHapus, idLembaga, opsiLembaga, siapkanLembaga, susunLembaga, urutkanLembaga, validasiKas, validasiLembaga } from '../../lib/lembaga';
import { FREKUENSI, HARI_NAMA, BULAN_NAMA, BULAN_HIJRI, berikutnya, pengecualianTeks, polaTeks, toStr, validasiRutin } from '../../lib/rutin';

const KATEGORI = BIDANG; // keagamaan, sosial, kemanusiaan (sesuai AD/ART)
const DIVISI = ['Pembina', 'Pengawas', 'Pengurus Harian', 'Unit'];
const rupiah = (n) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(n || 0);

const PROFILE_FIELDS = [
  { name: 'namaYayasan', label: 'Nama Yayasan' },
  { name: 'statusHukum', label: 'Status Hukum (tampil di bawah nama yayasan, ucapan terima kasih, dan laporan; mis. Akta Notaris No. … / SK Kemenkumham AHU-…)', type: 'textarea', rows: 2 },
  { name: 'tagline', label: 'Tagline' },
  { name: 'deskripsi', label: 'Deskripsi', type: 'textarea' },
  { name: 'logoUrl', label: 'Logo Yayasan', type: 'image', folder: 'logos' },
  { name: 'alamat', label: 'Alamat', type: 'textarea' },
  { name: 'telepon', label: 'Telepon' },
  { name: 'email', label: 'Email' },
  { name: 'rekeningDonasi', label: 'Rekening Donasi' },
];
const INST_FIELDS = [
  { name: 'namaLembaga', label: 'Nama Lembaga / Sub Unit', required: true },
  { name: 'indukId', label: 'Sub unit dari (kosongkan = lembaga utama)', type: 'induk', init: '' },
  { name: 'jenis', label: 'Jenis sub unit', type: 'select', options: JENIS_SUB, init: 'Unit', when: (f) => !!f.indukId },
  { name: 'kategori', label: 'Bidang (menentukan kas)', type: 'select', options: KATEGORI, norm: normBidang, when: (f) => !f.indukId },
  { name: 'deskripsi', label: 'Deskripsi', type: 'textarea' },
  { name: 'logoUrl', label: 'Logo Lembaga', type: 'image', folder: 'logos' },
  { name: 'kepalaUnit', label: 'Kepala Unit' },
  { name: 'alamat', label: 'Alamat (untuk kop surat; kosong = alamat yayasan. Data lembaga terbaca publik seperti profil yayasan)', type: 'textarea', rows: 2 },
  { name: 'telepon', label: 'Telepon (untuk kop surat)' },
  { name: 'email', label: 'Email (untuk kop surat)' },
  { name: 'programUnggulan', label: 'Program Unggulan', type: 'textarea' },
  { name: 'urutan', label: 'Nomor Urut Tampil', type: 'number' },
];
const BOARD_FIELDS = [
  { name: 'nama', label: 'Nama', required: true },
  { name: 'jabatan', label: 'Jabatan', required: true },
  { name: 'divisi', label: 'Divisi', type: 'select', options: DIVISI },
  { name: 'fotoUrl', label: 'Foto', type: 'image', folder: 'board' },
  { name: 'urutan', label: 'Nomor Urut Tampil', type: 'number' },
];
const TRX_FIELDS = [
  { name: 'tanggal', label: 'Tanggal', type: 'date', required: true },
  { name: 'tipe', label: 'Jenis', type: 'select', options: ['masuk', 'keluar'] },
  { name: 'kategoriUnit', label: 'Bidang (Kas)', type: 'select', options: KATEGORI, norm: normBidang },
  { name: 'unitId', label: 'Lembaga / Sub Unit (opsional, untuk rincian laporan)', type: 'lembaga', kosong: 'Tanpa rincian lembaga' },
  { name: 'dana', label: 'Jenis dana (zakat & wakaf dilaporkan terpisah dari dana umum)', type: 'select', options: DANA, init: 'Tidak terikat', norm: normDana },
  { name: 'jumlah', label: 'Jumlah (Rp)', type: 'number', required: true, min: 1 },
  { name: 'keterangan', label: 'Keterangan', type: 'textarea' },
  { name: 'bukti', label: 'Bukti Transaksi (foto nota/kwitansi)', type: 'bukti' },
];

const LEMBAGA_LABEL = 'Lembaga (kosongkan = umum / seluruh yayasan)';
const ANN_FIELDS = [
  { name: 'judul', label: 'Judul', required: true },
  { name: 'tanggal', label: 'Tanggal', type: 'date', required: true },
  { name: 'lembaga', label: LEMBAGA_LABEL, type: 'lembaga' },
  { name: 'sematkan', label: 'Sematkan di atas (penting)', type: 'select', options: ['Tidak', 'Ya'] },
  { name: 'isi', label: 'Isi pengumuman / berita', type: 'textarea', rows: 6, required: true },
  { name: 'gambarUrl', label: 'Gambar (opsional)', type: 'image', folder: 'berita', maxSize: 900, quality: 0.7 },
  { name: 'lampiranPdfUrl', label: 'Lampiran PDF (opsional, maks. 10 MB)', type: 'pdf' },
];
const AMAL_FIELDS = [
  { name: 'judul', label: 'Judul (mis. Wirid Harian, Dzikir Pagi & Petang)', required: true },
  { name: 'kategori', label: 'Kategori', type: 'select', options: KATEGORI_AMAL },
  { name: 'keterangan', label: 'Keterangan singkat (opsional)', type: 'textarea', rows: 3 },
  { name: 'pdfUrl', label: 'Berkas PDF (maks. 10 MB; makin kecil makin hemat kuota Cloudinary)', type: 'pdf', folder: 'amaliyah-dzikir' },
  { name: 'urutan', label: 'Nomor urut tampil (kecil = di atas)', type: 'number' },
  { name: 'tampil', label: 'Tampilkan di beranda', type: 'select', options: ['Ya', 'Tidak'] },
];
const validasiAmal = (f) => (pdfAman(f.pdfUrl) ? '' : 'Unggah berkas PDF dulu (tombol Upload PDF) dan tunggu sampai selesai');
const EVT_FIELDS = [
  { name: 'judul', label: 'Nama Kegiatan', required: true },
  { name: 'programId', label: 'Bagian dari Program (opsional; unit pelaksana mengikuti program)', type: 'program' },
  { name: 'tanggal', label: 'Tanggal', type: 'date', required: true },
  { name: 'jamMulai', label: 'Jam Mulai', type: 'time' },
  { name: 'jamSelesai', label: 'Jam Selesai', type: 'time' },
  { name: 'lokasi', label: 'Lokasi' },
  { name: 'lembaga', label: LEMBAGA_LABEL, type: 'lembaga' },
  { name: 'deskripsi', label: 'Deskripsi', type: 'textarea' },
  { name: 'gambarUrl', label: 'Foto / banner kegiatan (opsional)', type: 'image', folder: 'kegiatan', maxSize: 900, quality: 0.7 },
];
const ADA = (...k) => (f) => k.includes(f.frekuensi);
const PEKAN_OPS = [{ value: '1', label: 'Pekan ke-1' }, { value: '2', label: 'Pekan ke-2' }, { value: '3', label: 'Pekan ke-3' }, { value: '4', label: 'Pekan ke-4' }, { value: '5', label: 'Pekan terakhir' }];
const HARI_OPS = HARI_NAMA.map((label, i) => ({ value: String(i), label }));
const BULAN_OPS = BULAN_NAMA.map((label, i) => ({ value: String(i + 1), label }));
const BULAN_H_OPS = BULAN_HIJRI.map((label, i) => ({ value: String(i + 1), label }));
const GESER_OPS = [
  { value: '0', label: 'Ikuti kalender Umm al-Qura (bawaan)' },
  { value: '-1', label: 'Sehari lebih lambat (sering cocok dgn penetapan Kemenag RI)' },
  { value: '1', label: 'Sehari lebih cepat' },
];
const BULANAN_N = ['bulanan_2', 'bulanan_3', 'bulanan_4', 'bulanan_5'];
const HIJRI_N = ['hijriah_bulanan_2', 'hijriah_bulanan_3', 'hijriah_bulanan_4', 'hijriah_bulanan_5'];
const HIJRI = ADA('hijriah_bulanan', 'hijriah_tahunan', ...HIJRI_N);
// `when` = field hanya tampil bila fungsi mengembalikan true (lihat FormFields)
const RTN_FIELDS = [
  { name: 'judul', label: 'Nama Kegiatan Rutin', required: true },
  { name: 'programId', label: 'Bagian dari Program (opsional; unit pelaksana mengikuti program)', type: 'program' },
  { name: 'frekuensi', label: 'Pengulangan', type: 'select', options: FREKUENSI },
  { name: 'hari', label: 'Hari pelaksanaan', type: 'checks', options: HARI_OPS, init: [], when: ADA('mingguan') },
  { name: 'pekanKe', label: 'Pekan ke-', type: 'select', options: PEKAN_OPS, when: ADA('bulanan_pekan') },
  { name: 'hariPekan', label: 'Hari', type: 'select', options: HARI_OPS, init: '5', when: ADA('bulanan_pekan') },
  { name: 'tanggal', label: 'Tanggal (angka terakhir bulan dipakai bila bulannya lebih pendek)', type: 'number', min: 1, init: 1, when: ADA('bulanan_tanggal', ...BULANAN_N, 'tahunan', 'hijriah_tahunan') },
  { name: 'bulan', label: 'Bulan', type: 'select', options: BULAN_OPS, when: ADA('tahunan') },
  { name: 'bulanH', label: 'Bulan Hijriah', type: 'select', options: BULAN_H_OPS, when: ADA('hijriah_tahunan') },
  { name: 'tanggalDaftar', label: 'Tanggal Hijriah (1–30, pisahkan koma, mis. 13,14,15)', when: ADA('hijriah_bulanan', ...HIJRI_N) },
  { name: 'geserHijri', label: 'Koreksi kalender Hijriah', type: 'select', options: GESER_OPS, when: HIJRI },
  { name: 'mulai', label: 'Mulai berlaku (untuk "2 pekan sekali" = tanggal pelaksanaan pertama; untuk "tiap N bulan" = bulan pertama dihitung dari sini)', type: 'date', required: true },
  { name: 'sampai', label: 'Berakhir pada (kosongkan = tanpa batas)', type: 'date' },
  { name: 'jamMulai', label: 'Jam Mulai', type: 'time' },
  { name: 'jamSelesai', label: 'Jam Selesai', type: 'time' },
  { name: 'lokasi', label: 'Lokasi' },
  { name: 'lembaga', label: LEMBAGA_LABEL, type: 'lembaga' },
  { name: 'deskripsi', label: 'Deskripsi', type: 'textarea' },
  { name: 'liburRamadan', label: 'Ditiadakan selama bulan Ramadan?', type: 'select', options: ['Tidak', 'Ya'] },
  { name: 'pengecualian', label: 'Tanggal ditiadakan / libur (opsional). Contoh: 2026-12-25, 2026-12-28..2027-01-02', type: 'textarea', rows: 2 },
  { name: 'aktif', label: 'Tampilkan di beranda', type: 'select', options: ['Ya', 'Tidak'] },
];
const GAL_FIELDS = [
  { name: 'gambarUrl', label: 'Foto', type: 'image', folder: 'galeri', maxSize: 800, quality: 0.65, required: true },
  { name: 'keterangan', label: 'Keterangan' },
  { name: 'tanggal', label: 'Tanggal', type: 'date', required: true },
  { name: 'lembaga', label: LEMBAGA_LABEL, type: 'lembaga' },
];

const MASJID_LABEL = 'Masjid / Musholla (kosongkan = masjid utama)';
const PRG_FIELDS = [
  { name: 'judul', label: 'Nama Program / Kegiatan', required: true },
  { name: 'jenis', label: 'Jenis', type: 'select', options: JENIS_PROGRAM },
  { name: 'lembaga', label: 'Unit / Sub Unit pelaksana (kosongkan = tingkat yayasan)', type: 'lembaga', kosong: 'Yayasan' },
  { name: 'siklus', label: 'Siklus program', type: 'select', options: [{ value: '', label: 'Belum ditentukan' }, ...SIKLUS.map((s) => ({ value: s, label: s }))] },
  { name: 'status', label: 'Status', type: 'select', options: STATUS_PROGRAM },
  { name: 'periode', label: 'Periode (mis. 2026/2027)' },
  { name: 'jadwal', label: 'Waktu pelaksanaan (mis. Setiap Ahad pagi)' },
  { name: 'sasaran', label: 'Sasaran' },
  { name: 'penanggungJawab', label: 'Penanggung Jawab' },
  { name: 'deskripsi', label: 'Deskripsi', type: 'textarea' },
  { name: 'urutan', label: 'Nomor Urut Tampil', type: 'number' },
  { name: 'tampil', label: 'Tampilkan di beranda', type: 'select', options: ['Ya', 'Tidak'] },
];
const JMT_FIELDS = [
  { name: 'tanggal', label: 'Tanggal (hari Jumat)', type: 'date', required: true },
  { name: 'lembaga', label: MASJID_LABEL, type: 'lembaga', kosong: MASJID_UTAMA },
  { name: 'khatib', label: 'Khatib', required: true },
  { name: 'imam', label: 'Imam', required: true },
  { name: 'muadzin', label: 'Muadzin', required: true },
  { name: 'tema', label: 'Tema khutbah (opsional)' },
  { name: 'catatan', label: 'Catatan / petugas pengganti (tampil publik)', type: 'textarea', rows: 2 },
];
const RWT_FIELDS = [
  { name: 'waktu', label: 'Waktu shalat', type: 'select', options: WAKTU },
  { name: 'lembaga', label: MASJID_LABEL, type: 'lembaga', kosong: MASJID_UTAMA },
  { name: 'imam', label: 'Imam', required: true },
  { name: 'badal', label: 'Badal (pengganti)' },
  { name: 'hari', label: 'Hari bertugas (tidak dipilih = setiap hari)', type: 'checks', init: [], options: HARI_PEKAN.map(([value, label]) => ({ value, label })) },
];
const byWaktu = (a, b) => WAKTU.indexOf(a.waktu) - WAKTU.indexOf(b.waktu);

function JumatTab() {
  const [versi, setVersi] = useState(0); // muat ulang daftar setelah giliran otomatis dibuat
  return (
    <>
      <GiliranJumat onSelesai={() => setVersi((v) => v + 1)} />
      <CrudTab key={versi} col="jadwal_jumat" fields={JMT_FIELDS} sort={byTanggal} validate={(f, id, list) => validasiJumat(f, list, id)}
        renderItem={(j) => (<><p className="font-semibold">{tanggalPanjang(j.tanggal)} · {j.lembaga || MASJID_UTAMA}</p><p className="text-slate-500">Khatib: {j.khatib} · Imam: {j.imam} · Muadzin: {j.muadzin}</p></>)} />
    </>
  );
}

function ProgramTab() {
  const [sub, setSub] = useState('program');
  const [programs, setPrograms] = useState(null);
  const [terkait, setTerkait] = useState(null); // { events, routine_events }; null = belum dimuat
  const [msg, setMsg] = useState('');
  const [siklus, setSiklus] = useState('Semua');
  const [versi, setVersi] = useState(0); // muat ulang daftar setelah migrasi

  const ambil = async (nama) => (await getDocs(collection(getDb(), nama))).docs.map((d) => ({ id: d.id, ...d.data() }));
  const muat = useCallback(async () => {
    try {
      const [p, events, routine_events] = await Promise.all(['programs', 'events', 'routine_events'].map(ambil));
      setPrograms(p); setTerkait({ events, routine_events });
    } catch (err) { setMsg('Gagal memuat data program: ' + err.message); }
  }, []);
  useEffect(() => { muat(); }, [muat, sub]);

  // Setelah program disimpan: samakan unit pelaksana pada kegiatan & rutin yang terhubung
  const sinkron = async (daftar) => {
    setPrograms(daftar);
    try {
      const ubah = [];
      for (const nama of ['events', 'routine_events']) {
        perluSinkron(daftar, await ambil(nama)).forEach((x) => ubah.push({ nama, ...x }));
      }
      for (const grup of bagiBatch(ubah.map((x) => [x]), 400)) {
        const b = writeBatch(getDb());
        grup.forEach((x) => b.update(doc(getDb(), x.nama, x.id), { lembaga: x.lembaga, updatedAt: serverTimestamp(), updatedBy: uidSaya() }));
        await b.commit();
      }
      if (ubah.length) { clearCache(); setMsg(`${ubah.length} kegiatan/rutin ikut disesuaikan ✓`); }
      await muat();
    } catch (err) { setMsg('Program tersimpan, tetapi sinkronisasi gagal: ' + err.message + '. Simpan ulang untuk mencoba lagi.'); }
  };

  const cegahHapus = (p) => {
    if (!terkait) return 'Data kegiatan belum selesai dimuat, coba lagi sebentar.';
    const n = tertaut(p.id, terkait.events).length + tertaut(p.id, terkait.routine_events).length;
    return n ? `"${p.judul}" masih terhubung dengan ${n} kegiatan/rutin. Lepaskan dulu keterkaitannya.` : '';
  };
  const namaProgram = (id) => programs?.find((p) => p.id === id)?.judul;
  const siapkan = (d) => lembagaDariProgram(d, programs || []);
  const tandaProgram = (id) => (namaProgram(id) ? <p className="text-xs font-semibold text-brand-700">Program: {namaProgram(id)}</p> : null);

  return (
    <>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Jenis data">
        {[['program', 'Program'], ['kegiatan', 'Kegiatan'], ['rutin', 'Rutin']].map(([id, label]) => (
          <button key={id} type="button" aria-pressed={sub === id} className={sub === id ? 'btn' : 'btn-light'} onClick={() => setSub(id)}>{label}</button>
        ))}
      </div>
      {msg && <p className="text-sm text-slate-600">{msg}</p>}
      {sub === 'program' && (
        <>
        <MigrasiProgram onSelesai={() => { setVersi((v) => v + 1); muat(); }} />
        <div className="flex flex-wrap gap-2" role="group" aria-label="Saring menurut siklus">
          {['Semua', ...SIKLUS, 'Belum ditentukan'].map((s) => (
            <button key={s} type="button" aria-pressed={siklus === s} className={siklus === s ? 'btn' : 'btn-light'} onClick={() => setSiklus(s)}>{s}</button>
          ))}
        </div>
        <CrudTab key={versi} col="programs" fields={PRG_FIELDS} sort={byUrutan} numberFields={['urutan']} onSaved={sinkron} cegahHapus={cegahHapus}
          saring={siklus === 'Semua' ? undefined : (p) => (p.siklus || 'Belum ditentukan') === siklus}
          renderItem={(p) => (<><p className="font-semibold">{p.tampil === 'Tidak' && '🚫 '}{p.judul}</p><p className="truncate text-slate-500">{p.jenis}{p.siklus ? ` ${p.siklus}` : ''} · {p.lembaga || 'Yayasan'} · {p.status}</p>
            {terkait && <p className="text-xs text-slate-500">{tertaut(p.id, terkait.events).length} kegiatan · {tertaut(p.id, terkait.routine_events).length} rutin</p>}</>)} />
        </>
      )}
      {sub === 'kegiatan' && (programs ? (
        <CrudTab col="events" fields={EVT_FIELDS} sort={byTanggalAsc} siapkan={siapkan}
          renderItem={(e) => (<><p className="font-semibold">{e.judul}</p>{tandaProgram(e.programId)}<p className="truncate text-slate-500">{e.tanggal}{e.jamMulai ? ` · ${e.jamMulai}` : ''} · {e.lembaga || 'Umum'}{e.lokasi ? ` · ${e.lokasi}` : ''}</p>{e.gambarUrl && <img src={e.gambarUrl} alt="" className="mt-1 h-12 w-20 rounded object-cover" />}</>)} />
      ) : <p className="text-sm text-slate-500">Memuat…</p>)}
      {sub === 'rutin' && (programs ? (
        <>
          <p className="rounded-xl bg-brand-50 p-4 text-sm text-brand-900">
            Isi aturan pengulangan <b>sekali saja</b> (mis. “Setiap Jumat”, “Tiap 10 Muharram”). Libur sesekali atau selama Ramadan dicatat di kolom pengecualian; beranda menghitung tanggal berikutnya otomatis.
          </p>
          <CrudTab col="routine_events" fields={RTN_FIELDS} sort={byJudul} numberFields={['tanggal']} validate={validasiRutin} siapkan={siapkan}
            renderItem={(r) => {
              const nx = berikutnya(r, toStr(new Date()));
              return (<>
                <p className="font-semibold">{r.aktif === 'Tidak' && '🚫 '}{r.judul} <span className="text-xs font-normal text-brand-700">({polaTeks(r)})</span></p>
                {tandaProgram(r.programId)}
                <p className="truncate text-slate-500">{r.jamMulai ? `${r.jamMulai} · ` : ''}{r.lembaga || 'Umum'}{r.lokasi ? ` · ${r.lokasi}` : ''} · {nx ? `berikutnya ${nx}` : 'sudah berakhir / belum dimulai'}{pengecualianTeks(r) ? ` · ${pengecualianTeks(r)}` : ''}</p>
              </>);
            }} />
        </>
      ) : <p className="text-sm text-slate-500">Memuat…</p>)}
    </>
  );
}

const byUrutan = (a, b) => (a.urutan || 0) - (b.urutan || 0)
  || String(a.namaLembaga || a.nama || '').localeCompare(String(b.namaLembaga || b.nama || ''));
const byTanggalAsc = (a, b) => String(a.tanggal || '').localeCompare(String(b.tanggal || ''));
const byJudul = (a, b) => String(a.judul || '').localeCompare(String(b.judul || ''));
const byTanggal = (a, b) => String(b.tanggal || '').localeCompare(String(a.tanggal || ''));
const initOf = (fields) => Object.fromEntries(fields.map((f) => [f.name,
  f.init !== undefined ? f.init
    : f.type === 'select' ? (typeof f.options[0] === 'object' ? f.options[0].value : f.options[0])
      : f.type === 'checks' ? [] : f.type === 'number' ? 0 : '']));

// Pilihan lembaga (nilai tersimpan = nama). Sub unit tampil menjorok di bawah induknya.
function LembagaSelect({ value, onChange, kosong = 'Umum (seluruh yayasan)' }) {
  const [opts, setOpts] = useState([]);
  useEffect(() => {
    getDocs(collection(getDb(), 'institutions'))
      .then((snap) => setOpts(opsiLembaga(snap.docs.map((d) => ({ id: d.id, ...d.data() })))))
      .catch(() => {});
  }, []);
  const ada = (n) => opts.some((o) => o.nama === n);
  return (
    <select className="inp" value={value ?? ''} onChange={(e) => onChange(e.target.value)}>
      <option value="">{kosong}</option>
      {opts.map((o) => <option key={o.nama} value={o.nama}>{o.label}</option>)}
      {value && !ada(value) && <option value={value}>{value}</option>}
    </select>
  );
}

// Pilih lembaga induk (hanya lembaga utama) untuk sub unit; nilai tersimpan = ID dokumen
function IndukSelect({ value, onChange }) {
  const [opts, setOpts] = useState([]);
  useEffect(() => {
    getDocs(collection(getDb(), 'institutions'))
      .then((snap) => setOpts(susunLembaga(snap.docs.map((d) => ({ id: d.id, ...d.data() }))).map((u) => ({ id: u.id, nama: u.namaLembaga, kategori: u.kategori }))))
      .catch(() => {});
  }, []);
  return (
    <select className="inp" value={value ?? ''} onChange={(e) => onChange(e.target.value)}>
      <option value="">— Lembaga utama (bukan sub unit) —</option>
      {opts.map((o) => <option key={o.id} value={o.id}>{o.nama} ({o.kategori})</option>)}
      {value && !opts.some((o) => o.id === value) && <option value={value}>(induk tidak ditemukan)</option>}
    </select>
  );
}

function ProgramSelect({ value, onChange }) {
  const [opts, setOpts] = useState([]);
  useEffect(() => {
    getDocs(collection(getDb(), 'programs'))
      .then((s) => setOpts(s.docs.map((d) => ({ id: d.id, ...d.data() })).sort(byJudul)))
      .catch(() => {});
  }, []);
  return (
    <select className="inp" value={value ?? ''} onChange={(e) => onChange(e.target.value)}>
      <option value="">Tanpa program</option>
      {opts.map((p) => <option key={p.id} value={p.id}>{p.judul} ({p.lembaga || 'Yayasan'})</option>)}
      {value && !opts.some((p) => p.id === value) && <option value={value}>(program tidak ditemukan)</option>}
    </select>
  );
}

function Field({ f, value, onChange }) {
  const [up, setUp] = useState(false);
  const base = { value: value ?? '', required: f.required };
  if (f.type === 'lembaga') return <LembagaSelect value={value} onChange={onChange} kosong={f.kosong} />;
  if (f.type === 'program') return <ProgramSelect value={value} onChange={onChange} />;
  if (f.type === 'induk') return <IndukSelect value={value} onChange={onChange} />;
  if (f.type === 'textarea') return <textarea rows={f.rows || 3} className="inp" {...base} onChange={(e) => onChange(e.target.value)} />;
  if (f.type === 'select') {
    return (
      <select className="inp" {...base} onChange={(e) => onChange(e.target.value)}>
        {f.options.map((o) => (typeof o === 'object'
          ? <option key={o.value} value={o.value}>{o.label}</option>
          : <option key={o} value={o}>{o}</option>))}
      </select>
    );
  }
  if (f.type === 'color') {
    const v = /^#[0-9a-f]{6}$/i.test(value || '') ? value : '#000000';
    return (
      <div className="flex items-center gap-3">
        <input type="color" value={v} onChange={(e) => onChange(e.target.value)} className="h-10 w-14 cursor-pointer rounded border border-slate-300 bg-white p-1" />
        <input className="inp !w-32 font-mono" value={value ?? ''} maxLength={7} onChange={(e) => onChange(e.target.value)} />
      </div>
    );
  }
  if (f.type === 'range') {
    return (
      <div className="flex items-center gap-3">
        <input type="range" min={f.min} max={f.max} step={f.step || 1} value={Number(value) || 0} onChange={(e) => onChange(e.target.value)} className="w-full accent-brand-700" />
        <span className="w-12 text-right text-sm tabular-nums">{Number(value) || 0}%</span>
      </div>
    );
  }
  if (f.type === 'checks') {
    const cur = Array.isArray(value) ? value.map(String) : [];
    const toggle = (v) => onChange(cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v]);
    return (
      <div className="flex flex-wrap gap-2">
        {f.options.map((o) => (
          <label key={o.value} className={`cursor-pointer rounded-lg border px-3 py-1.5 text-sm ${cur.includes(o.value) ? 'border-brand-700 bg-brand-700 text-white' : 'border-slate-300 bg-white hover:bg-slate-100'}`}>
            <input type="checkbox" className="sr-only" checked={cur.includes(o.value)} onChange={() => toggle(o.value)} />{o.label}
          </label>
        ))}
      </div>
    );
  }
  if (f.type === 'bukti') return <BuktiField value={value} onChange={onChange} />;
  if (f.type === 'pdf') {
    if (!pdfAktif()) return <p className="rounded-lg bg-slate-100 p-3 text-xs text-slate-600">Lampiran PDF butuh Cloudinary: isi <code>NEXT_PUBLIC_CLOUDINARY_PDF_PRESET</code> di Vercel lalu Redeploy (lihat README).</p>;
    const handlePdf = async (e) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      setUp(true);
      try { onChange(await uploadPdf(file, f.folder)); } catch (err) { alert('Upload PDF gagal: ' + err.message); }
      setUp(false);
    };
    return (
      <div className="flex flex-wrap items-center gap-3">
        <label className="btn-light cursor-pointer">
          {up ? <Loader2 size={14} className="animate-spin" /> : <FileText size={14} />} {value ? 'Ganti PDF' : 'Upload PDF'}
          <input type="file" accept="application/pdf,.pdf" className="hidden" onChange={handlePdf} />
        </label>
        {value && <a href={value} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold text-brand-700 hover:underline">Lihat PDF terunggah</a>}
        {value && <button type="button" className="btn-light !text-red-600" onClick={() => onChange('')}><Trash2 size={14} /> Hapus</button>}
        <p className="w-full text-xs text-slate-500">Maks. {PDF_MAKS_MB} MB. Menghapus lampiran di sini hanya melepas dari pengumuman; berkasnya tetap ada di Cloudinary.</p>
      </div>
    );
  }
  if (f.type === 'image') {
    const handle = async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      setUp(true);
      try { onChange(await uploadImage(file, f.folder, f.maxSize ? { maxSize: f.maxSize, quality: f.quality } : undefined)); } catch (err) { alert('Upload gagal: ' + err.message); }
      setUp(false);
    };
    return (
      <div className="flex items-center gap-3">
        {value ? <img src={value} alt="" className={f.folder === 'logos' ? 'h-14 max-w-[8rem] object-contain' : `border object-cover ${f.maxSize ? 'h-16 w-24 rounded-lg' : 'h-14 w-14 rounded-full'}`} /> : <div className="flex h-14 w-14 items-center justify-center rounded-full bg-slate-100"><Upload size={18} /></div>}
        <label className="btn-light cursor-pointer">
          {up ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />} {value ? 'Ganti' : 'Upload'}
          <input type="file" accept="image/*" className="hidden" onChange={handle} />
        </label>
        {f.clearable && value && <button type="button" className="btn-light !text-red-600" onClick={() => onChange('')}><Trash2 size={14} /> Hapus</button>}
      </div>
    );
  }
  return <input type={f.type || 'text'} className="inp" {...base} min={f.min} onChange={(e) => onChange(f.type === 'number' ? e.target.value : e.target.value)} />;
}

function FormFields({ fields, form, setForm, onFieldChange }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {fields.filter((f) => !f.when || f.when(form)).map((f) => (
        <div key={f.name} className={['textarea', 'image', 'pdf', 'bukti', 'checks'].includes(f.type) ? 'sm:col-span-2' : ''}>
          <label className="mb-1 block text-sm font-medium">{f.label}</label>
          <Field f={f} value={form[f.name]} onChange={(v) => { onFieldChange?.(f, form[f.name], v); setForm((p) => ({ ...p, [f.name]: v })); }} />
        </div>
      ))}
    </div>
  );
}

// Ringkasan isi profil untuk jejak audit (tanpa logo/deskripsi panjang)
const profilLog = (o) => Object.fromEntries(['namaYayasan', 'statusHukum', 'tagline', 'alamat', 'telepon', 'email', 'rekeningDonasi'].map((k) => [k, o?.[k] ? String(o[k]).slice(0, 300) : null]));

// Ambil hanya field yang ada di formulir (urut sesuai daftar field): dasar perbandingan "isian berubah?" dan isi draf.
// Field dokumen lain (mis. Timestamp) sengaja tidak ikut agar tidak rusak saat melewati JSON.
const ambilForm = (fields, o) => Object.fromEntries(fields.map((f) => [f.name, o?.[f.name] ?? initOf([f])[f.name]]));

function ProfileTab() {
  const draf = useDrafAwal('profil'); // draf dari sesi ini (mis. sebelum refresh); null bila tidak ada
  const [form, setForm] = useState(() => ({ ...initOf(PROFILE_FIELDS), ...(draf?.form || {}) }));
  const [dasar, setDasar] = useState(null); // keadaan tersimpan di server; null = belum selesai dimuat
  const [dipulihkan, setDipulihkan] = useState(!!draf);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const awal = useRef({});
  // Rekening donasi tampil publik dan menentukan ke mana uang donasi mengalir: hanya pemilik yang boleh mengubahnya (juga ditegakkan firestore.rules)
  const pemilik = isOwnerEmail(getAuthInstance().currentUser?.email);
  const fields = pemilik ? PROFILE_FIELDS : PROFILE_FIELDS.filter((f) => f.name !== 'rekeningDonasi');

  useEffect(() => {
    getDoc(doc(getDb(), 'settings', 'profile')).then((s) => {
      if (s.exists()) { awal.current = s.data(); if (!draf) setForm((p) => ({ ...p, ...s.data() })); } // draf menang atas data server
      setDasar(ambilForm(PROFILE_FIELDS, s.exists() ? s.data() : {}));
    }).catch(() => {});
  }, [draf]);

  const kotor = dasar !== null && sidik(ambilForm(PROFILE_FIELDS, form)) !== sidik(dasar);
  useDraf('profil', { form: ambilForm(PROFILE_FIELDS, form) }, kotor, dasar !== null);
  const buangDraf = () => { setForm({ ...initOf(PROFILE_FIELDS), ...dasar }); setDipulihkan(false); };

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const payload = { ...form };
      if (!pemilik) delete payload.rekeningDonasi;
      const db = getDb();
      const b = writeBatch(db);
      b.set(doc(db, 'settings', 'profile'), payload, { merge: true });
      b.set(refLog(), isiLog({ koleksi: 'settings', aksi: 'ubah', docId: 'profile', sebelum: profilLog(awal.current), sesudah: profilLog({ ...awal.current, ...payload }), sumber: 'profil' }));
      await b.commit();
      awal.current = { ...awal.current, ...payload };
      setDasar(ambilForm(PROFILE_FIELDS, awal.current)); // awal.current masih memuat rekening dari server bila bukan pemilik
      setDipulihkan(false);
      clearCache();
      setMsg('Tersimpan ✓');
    } catch (err) { setMsg('Gagal: ' + err.message); }
    setBusy(false);
  };

  return (
    <form onSubmit={save} className="space-y-5 rounded-2xl bg-white p-6 shadow-sm">
      <DrafBanner tampil={dipulihkan && kotor} onBuang={buangDraf} />
      {!pemilik && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">Rekening donasi hanya dapat diubah oleh pemilik. Perubahan identitas lain dicatat di Riwayat.</p>}
      <FormFields fields={fields} form={form} setForm={setForm} />
      <div className="flex items-center gap-3">
        <button className="btn" disabled={busy}>{busy && <Loader2 size={14} className="animate-spin" />} Simpan Perubahan</button>
        <span className="text-sm text-slate-500">{msg}</span>
      </div>
    </form>
  );
}

function TampilanTab() {
  const draf = useDrafAwal('tampilan');
  const [form, setForm] = useState(() => (draf?.form ? mergeTampilan(draf.form) : DEFAULT_TAMPILAN));
  const [dasar, setDasar] = useState(DEFAULT_TAMPILAN); // keadaan tersimpan di server
  const [dipulihkan, setDipulihkan] = useState(!!draf);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    getDoc(doc(getDb(), 'settings', 'tampilan'))
      .then((s) => {
        const server = s.exists() ? mergeTampilan(s.data()) : DEFAULT_TAMPILAN;
        setDasar(server);
        if (!draf) setForm(server); // draf menang atas data server
      })
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, [draf]);

  const kotor = loaded && sidik(form) !== sidik(dasar);
  useDraf('tampilan', { form }, kotor, loaded);
  const buangDraf = () => { setForm(dasar); setDipulihkan(false); };

  // Pratinjau langsung: warna/font berubah saat diedit (cache baru ditulis setelah Simpan)
  useEffect(() => { if (loaded) applyTheme(form, { cache: false }); }, [form, loaded]);

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await setDoc(doc(getDb(), 'settings', 'tampilan'), form, { merge: true });
      applyTheme(form);
      setDasar(form);
      setDipulihkan(false);
      clearCache();
      setMsg('Tersimpan ✓ — buka beranda untuk melihat hasilnya');
    } catch (err) { setMsg('Gagal: ' + err.message); }
    setBusy(false);
  };

  const reset = async () => {
    if (!(await tanya('Kembalikan semua pengaturan tampilan ke bawaan? (Foto latar ikut dihapus dari form; klik Simpan untuk menerapkan.)', { ya: 'Kembalikan' }))) return;
    setForm(DEFAULT_TAMPILAN);
  };

  if (!loaded) return <div className="flex justify-center p-10"><Loader2 className="animate-spin text-brand-700" /></div>;

  return (
    <form onSubmit={save} className="space-y-6">
      <DrafBanner tampil={dipulihkan && kotor} onBuang={buangDraf} />
      <p className="rounded-xl bg-brand-50 p-4 text-sm text-brand-900">
        Warna dan font langsung berubah di halaman ini sebagai pratinjau. Tekan <b>Simpan Tampilan</b> agar berlaku di beranda.
        Pengunjung melihat perubahan paling lambat 10 menit kemudian (cache).
      </p>
      {isCloudinaryOn()
        ? <p className="rounded-xl bg-emerald-50 p-4 text-sm text-emerald-900">✓ Cloudinary aktif: foto yang diunggah disimpan di Cloudinary dan tidak memakai kuota Firestore.</p>
        : <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">⚠ Cloudinary belum aktif: foto yang diunggah akan disimpan di Firestore dan memakan kuota Spark. Isi <code>NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME</code> dan <code>NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET</code> di Vercel lalu Redeploy, atau tempel URL foto di kolom “URL foto”.</p>}
      {TAMPILAN_GROUPS.map((g) => (
        <section key={g.id} className="space-y-4 rounded-2xl bg-white p-6 shadow-sm">
          <h3 className="font-bold text-brand-800">{g.title}</h3>
          <FormFields fields={g.fields} form={form} setForm={setForm} />
        </section>
      ))}
      <div className="sticky bottom-0 flex flex-wrap items-center gap-3 rounded-2xl border bg-white p-4 shadow-lg">
        <button className="btn" disabled={busy}>{busy && <Loader2 size={14} className="animate-spin" />} Simpan Tampilan</button>
        <button type="button" className="btn-light" onClick={reset}><RotateCcw size={14} /> Kembalikan bawaan</button>
        <span className="text-sm text-slate-500">{msg}</span>
      </div>
    </form>
  );
}

// susun(list) = urutan khusus seluruh daftar; siapkan(data, daftar) = ubah data sebelum disimpan; cegahHapus(item, daftar) = pesan bila tak boleh dihapus
// Unggah banyak foto galeri sekaligus. Tiap foto punya tanggal & keterangan sendiri,
// jadi satu kali unggah bisa berisi foto dari satu tanggal maupun beberapa tanggal berbeda.
// Di HP Android, File dari pemilih foto bisa menjadi tidak terbaca ("Gagal membaca file") bila baru dibaca
// beberapa saat kemudian. Jadi isi foto langsung disalin ke memori saat dipilih, sekaligus diperkecil
// (maks 1600 px) agar 40 foto tidak memenuhi memori HP.
async function salinFoto(file, maks = 1600, kualitas = 0.92) {
  const mentah = new Blob([await file.arrayBuffer()], { type: file.type || 'image/jpeg' });
  return new Promise((resolve) => {
    const url = URL.createObjectURL(mentah);
    const img = new window.Image();
    img.onload = () => {
      try {
        const sk = Math.min(1, maks / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * sk);
        c.height = Math.round(img.height * sk);
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        c.toBlob((b) => resolve(b || mentah), 'image/jpeg', kualitas);
      } catch (err) { URL.revokeObjectURL(url); resolve(mentah); }
    };
    img.onerror = () => { URL.revokeObjectURL(url); resolve(mentah); };
    img.src = url;
  });
}

const MAKS_FOTO = 40;
const TGL_OK = /^\d{4}-\d{2}-\d{2}$/;
function GaleriMassal({ onDone }) {
  const [items, setItems] = useState([]); // { key, file, url, tanggal, keterangan, status: ''|'proses'|'ok'|'gagal', err }
  const [tglUmum, setTglUmum] = useState(toStr(new Date()));
  const [lembaga, setLembaga] = useState('');
  const [busy, setBusy] = useState(false);
  const [menyiapkan, setMenyiapkan] = useState(false);
  const [msg, setMsg] = useState('');
  const itemsRef = useRef([]);
  itemsRef.current = items;
  useEffect(() => () => itemsRef.current.forEach((i) => URL.revokeObjectURL(i.url)), []);

  const ubah = (key, patch) => setItems((p) => p.map((i) => (i.key === key ? { ...i, ...patch } : i)));

  const tambah = async (e) => {
    const input = e.target;
    const files = [...(input.files || [])].filter((f) => f.type.startsWith('image/'));
    if (!files.length) { input.value = ''; return; }
    const sisa = Math.max(0, MAKS_FOTO - itemsRef.current.length);
    const dipilih = files.slice(0, sisa);
    setMenyiapkan(true);
    setMsg('');
    let gagalBaca = 0;
    for (const file of dipilih) { // satu per satu, hemat memori
      try {
        const blob = await salinFoto(file);
        setItems((p) => [...p, {
          key: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
          file: blob, url: URL.createObjectURL(blob), tanggal: tglUmum, keterangan: '', status: '', err: '',
        }]);
      } catch (err) { gagalBaca += 1; }
    }
    input.value = ''; // reset setelah semua foto tersalin; foto yang sama bisa dipilih lagi
    setMenyiapkan(false);
    const info = [];
    if (files.length > sisa) info.push(`Maksimal ${MAKS_FOTO} foto per unggahan; ${files.length - sisa} foto tidak dimasukkan.`);
    if (gagalBaca) info.push(`${gagalBaca} foto tidak bisa dibaca — pilih ulang dari galeri HP.`);
    setMsg(info.join(' '));
  };

  const hapus = (key) => {
    const it = itemsRef.current.find((i) => i.key === key);
    if (it) URL.revokeObjectURL(it.url);
    setItems((p) => p.filter((i) => i.key !== key));
  };

  const samakanTanggal = () => setItems((p) => p.map((i) => (i.status === 'ok' ? i : { ...i, tanggal: tglUmum })));

  const unggah = async () => {
    const antre = itemsRef.current.filter((i) => i.status !== 'ok');
    if (!antre.length) return;
    if (antre.some((i) => !TGL_OK.test(i.tanggal))) { setMsg('Tanggal setiap foto wajib diisi.'); return; }
    setBusy(true);
    setMsg('');
    const me = getAuthInstance().currentUser?.uid || ''; // galeri publik: UID, bukan email
    let ok = 0;
    let gagal = 0;
    let next = 0;
    const worker = async () => {
      while (next < antre.length) {
        const it = antre[next]; next += 1;
        ubah(it.key, { status: 'proses', err: '' });
        try {
          const gambarUrl = await uploadImage(it.file, 'galeri', { maxSize: 800, quality: 0.65 });
          await addDoc(collection(getDb(), 'gallery'), {
            gambarUrl, keterangan: it.keterangan.trim(), tanggal: it.tanggal, lembaga,
            createdAt: serverTimestamp(), createdBy: me, updatedAt: serverTimestamp(), updatedBy: me,
          });
          ok += 1;
          ubah(it.key, { status: 'ok' });
        } catch (err) {
          gagal += 1;
          ubah(it.key, { status: 'gagal', err: err.message });
        }
      }
    };
    await Promise.all([worker(), worker()]); // 2 foto diproses bersamaan (hemat memori HP)
    if (ok) clearCache();
    itemsRef.current.filter((i) => i.status === 'ok').forEach((i) => URL.revokeObjectURL(i.url));
    setItems((p) => p.filter((i) => i.status !== 'ok'));
    setMsg(gagal ? `${ok} foto tersimpan, ${gagal} gagal — periksa pesan di foto yang gagal lalu tekan Unggah lagi.` : `${ok} foto tersimpan ✓`);
    setBusy(false);
    if (ok) onDone?.();
  };

  const jumlah = items.filter((i) => i.status !== 'ok').length;
  return (
    <div className="space-y-4 rounded-2xl bg-white p-6 shadow-sm">
      <h3 className="font-bold">Unggah Banyak Foto Sekaligus</h3>
      <p className="text-sm text-slate-500">Pilih beberapa foto (bisa berkali-kali, maks {MAKS_FOTO}). Tanggal tiap foto bisa disamakan atau diatur sendiri-sendiri.</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-sm font-medium">Tanggal untuk foto yang dipilih</label>
          <div className="flex gap-2">
            <input type="date" className="inp" value={tglUmum} onChange={(e) => setTglUmum(e.target.value)} />
            <button type="button" className="btn-light whitespace-nowrap" disabled={busy || !items.length || !TGL_OK.test(tglUmum)} onClick={samakanTanggal}>Terapkan ke semua</button>
          </div>
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium">{LEMBAGA_LABEL} (berlaku untuk semua foto)</label>
          <LembagaSelect value={lembaga} onChange={setLembaga} />
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <label className={`btn-light cursor-pointer ${busy || menyiapkan || items.length >= MAKS_FOTO ? 'pointer-events-none opacity-50' : ''}`}>
          {menyiapkan ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />} {menyiapkan ? 'Menyiapkan…' : 'Pilih foto'}
          <input type="file" accept="image/*" multiple className="hidden" onChange={tambah} disabled={busy || menyiapkan} />
        </label>
        <button type="button" className="btn" disabled={busy || menyiapkan || !jumlah} onClick={unggah}>
          {busy ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />} Unggah {jumlah ? `${jumlah} foto` : ''}
        </button>
        <span className="text-sm text-slate-500">{msg}</span>
      </div>
      {items.length > 0 && (
        <ul className="space-y-3">
          {items.map((i) => (
            <li key={i.key} className="flex items-start gap-3 rounded-xl border p-3">
              <img src={i.url} alt="" className="h-16 w-16 flex-none rounded-lg object-cover" />
              <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-2">
                <input type="date" className="inp" value={i.tanggal} disabled={busy} onChange={(e) => ubah(i.key, { tanggal: e.target.value })} />
                <input className="inp" placeholder="Keterangan (opsional)" value={i.keterangan} disabled={busy} onChange={(e) => ubah(i.key, { keterangan: e.target.value })} />
                {i.status === 'proses' && <p className="text-xs text-slate-500 sm:col-span-2">Mengunggah…</p>}
                {i.status === 'gagal' && <p className="text-xs text-red-600 sm:col-span-2">Gagal: {i.err}</p>}
              </div>
              <button type="button" className="btn-light !px-2 !text-red-600" disabled={busy} onClick={() => hapus(i.key)} aria-label="Buang foto"><Trash2 size={14} /></button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function GaleriTab() {
  const [k, setK] = useState(0); // naikkan = muat ulang daftar galeri setelah unggahan massal
  return (
    <div className="space-y-6">
      <GaleriMassal onDone={() => setK((x) => x + 1)} />
      <CrudTab key={k} col="gallery" fields={GAL_FIELDS} sort={byTanggal}
        renderItem={(g) => (<div className="flex items-center gap-3">{g.gambarUrl && <img src={g.gambarUrl} alt="" className="h-12 w-12 rounded-lg object-cover" />}<div className="min-w-0"><p className="truncate font-semibold">{g.keterangan || 'Tanpa keterangan'}</p><p className="truncate text-slate-500">{g.tanggal} · {g.lembaga || 'Umum'}</p><div className="mt-1"><BagikanFoto foto={g} kecil /></div></div></div>)} />
    </div>
  );
}

function CrudTab({ col, fields, sort, renderItem, numberFields = [], onItems, onSaved, audit = false, validate, susun, siapkan, cegahHapus, saring }) {
  // Draf: isian form + data yang sedang diedit bertahan saat refresh (kunci per koleksi).
  const kunciDraf = `crud:${col}`;
  const draf = useDrafAwal(kunciDraf);
  const [items, setItems] = useState([]);
  const [form, setForm] = useState(() => ({ ...initOf(fields), ...(draf?.form || {}) }));
  const [editId, setEditId] = useState(draf?.editId ?? null);
  const [dipulihkan, setDipulihkan] = useState(!!draf);
  const dasarRef = useRef(draf?.dasar ?? initOf(fields)); // isian "bersih" (form kosong / data yang baru dibuka untuk diedit)
  const cekEditRef = useRef(draf?.editId || null); // id yang dipulihkan: pastikan datanya masih ada setelah daftar termuat
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const sidikForm = (o) => sidik(fields.map((f) => o?.[f.name] ?? null));
  const kotor = sidikForm(form) !== sidikForm(dasarRef.current);
  const onItemsRef = useRef(onItems);
  onItemsRef.current = onItems;
  const onSavedRef = useRef(onSaved);
  onSavedRef.current = onSaved;

  // Bukti yang sudah terunggah tetapi belum tersimpan di transaksi: hapus bila diganti/dibatalkan agar tidak jadi dokumen yatim
  const pendingRef = useRef(new Set());
  const trackBukti = (f, prev, next) => {
    if (f.type !== 'bukti' || prev === next) return;
    if (prev && pendingRef.current.has(prev)) { pendingRef.current.delete(prev); deleteBukti(prev); }
    if (next) pendingRef.current.add(next);
  };
  const discardPending = () => {
    const list = [...pendingRef.current];
    pendingRef.current.clear();
    list.forEach((v) => { deleteBukti(v); });
  };
  useDraf(kunciDraf, { form, editId, dasar: dasarRef.current }, kotor);
  // Tinggalkan tab = batalkan unggahan bukti yang belum disimpan. Efek ini SENGAJA dideklarasikan sesudah useDraf:
  // saat dilepas, penyimpanan terakhir draf berjalan dulu, baru bukti yang dibuang dicabut dari draf (agar draf tidak menunjuk bukti yang sudah terhapus).
  useEffect(() => () => {
    const dibuang = [...pendingRef.current];
    discardPending();
    if (!dibuang.length) return;
    const d = bacaDraf(kunciDraf);
    if (!d?.form) return;
    fields.filter((f) => f.type === 'bukti' && dibuang.includes(d.form[f.name])).forEach((f) => { d.form[f.name] = ''; });
    simpanDraf(kunciDraf, d);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Jejak audit (hanya bila audit=true): jejak tambah/ubah/hapus, tidak bisa diubah (lihat firestore.rules)
  const me = () => uidSaya(); // stempel pada dokumen publik = UID; email lengkap hanya di audit_log.oleh (khusus admin)
  const pick = (o) => (o ? Object.fromEntries(fields.map((f) => [f.name, o[f.name] ?? null])) : null);
  // Bila audit aktif, perubahan data dan jejaknya ditulis dalam SATU writeBatch (atomik): tidak ada perubahan tanpa jejak.
  const logDoc = (aksi, docId, sebelum, sesudah) => isiLog({ koleksi: col, aksi, docId, sebelum: pick(sebelum), sesudah: pick(sesudah) });

  const load = useCallback(async () => {
    try {
      const s = await getDocs(collection(getDb(), col));
      const mentah = s.docs.map((d) => ({ id: d.id, ...d.data() }));
      const list = susun ? susun(mentah) : mentah.sort(sort);
      setItems(list);
      onItemsRef.current?.(list);
      if (cekEditRef.current) {
        const id = cekEditRef.current;
        cekEditRef.current = null;
        if (!list.some((x) => x.id === id)) { // data yang sedang diedit sebelum refresh ternyata sudah dihapus
          setEditId(null);
          dasarRef.current = initOf(fields);
          setMsg('Data yang sedang diedit sudah tidak ada. Isian dipertahankan sebagai data baru.');
        }
      }
      return list;
    } catch (err) { setMsg('Gagal memuat: ' + err.message); return null; }
  }, [col, sort, susun]);

  useEffect(() => { load(); }, [load]);

  const reset = () => { const k = initOf(fields); dasarRef.current = k; setForm(k); setEditId(null); setDipulihkan(false); };

  const save = async (e) => {
    e.preventDefault();
    const visible = fields.filter((f) => !f.when || f.when(form));
    const missing = visible.find((f) => f.required && f.type === 'image' && !form[f.name]);
    if (missing) { setMsg(`${missing.label} wajib diisi`); return; }
    const kecil = visible.find((f) => f.min !== undefined && !(Number(form[f.name]) >= f.min));
    if (kecil) { setMsg(`${kecil.label} minimal ${kecil.min}`); return; }
    const salah = validate?.(form, editId, items);
    if (salah) { setMsg(salah); return; }
    setBusy(true);
    const data = { ...form };
    // buang isian milik field yang sedang tersembunyi (mis. hari saat pengulangan = bulanan)
    fields.filter((f) => f.when && !f.when(form)).forEach((f) => { data[f.name] = initOf([f])[f.name]; });
    numberFields.forEach((n) => { data[n] = Number(data[n]) || 0; });
    if (siapkan) Object.assign(data, siapkan(data, items));
    // bukti yang sedang disimpan tidak boleh ikut dihapus oleh pembersihan unggahan tertunda
    fields.filter((x) => x.type === 'bukti').forEach((f) => pendingRef.current.delete(data[f.name]));
    try {
      const stamp = { updatedAt: serverTimestamp(), updatedBy: me() };
      const db = getDb();
      if (editId) {
        const old = items.find((x) => x.id === editId);
        const ref = doc(db, col, editId);
        if (audit) {
          const b = writeBatch(db);
          const lr = refLog();
          b.update(ref, { ...data, logId: lr.id, ...stamp }); // logId: firestore.rules memeriksa jejak ini (getAfter) untuk transactions
          b.set(lr, logDoc('ubah', editId, old, data));
          await b.commit();
        } else await updateDoc(ref, { ...data, ...stamp });
        // hapus file bukti lama yang sudah diganti/dihapus (tidak untuk data beraudit: bukti lama tetap jadi arsip yang ditunjuk jejak audit)
        for (const f of audit ? [] : fields.filter((x) => x.type === 'bukti')) {
          if (old?.[f.name] && old[f.name] !== data[f.name]) await deleteBukti(old[f.name]);
        }
      } else {
        const ref = doc(collection(db, col));
        const isi = { ...data, createdAt: serverTimestamp(), createdBy: me(), ...stamp };
        if (audit) {
          const b = writeBatch(db);
          const lr = refLog();
          b.set(ref, { ...isi, logId: lr.id });
          b.set(lr, logDoc('tambah', ref.id, null, data));
          await b.commit();
        } else await setDoc(ref, isi);
      }
      clearCache();
      setMsg('Tersimpan ✓');
      reset();
      const list = await load();
      if (list && onSavedRef.current) await onSavedRef.current(list);
    } catch (err) { setMsg('Gagal: ' + err.message); }
    setBusy(false);
  };

  const remove = async (id) => {
    const blok = cegahHapus?.(items.find((x) => x.id === id) || {}, items);
    if (blok) { setMsg(blok); window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    if (!(await tanya('Hapus data ini?', { ya: 'Hapus' }))) return;
    try {
      const old = items.find((x) => x.id === id);
      if (audit) {
        const idLog = await pilihLogHapus(id); // ID log yang dikenali firestore.rules
        const b = writeBatch(getDb());
        b.delete(doc(getDb(), col, id));
        b.set(refLogId(idLog), logDoc('hapus', id, old, null));
        await b.commit();
      } else await deleteDoc(doc(getDb(), col, id));
      // Bukti transaksi beraudit TIDAK dihapus: jejak audit masih menunjuknya sebagai barang bukti
      for (const f of audit ? [] : fields.filter((x) => x.type === 'bukti')) await deleteBukti(old?.[f.name]);
      clearCache();
      const list = await load();
      if (list && onSavedRef.current) await onSavedRef.current(list);
    } catch (err) { setMsg('Gagal: ' + err.message); }
  };

  const cancel = () => { discardPending(); reset(); };

  const edit = (it) => {
    discardPending();
    setEditId(it.id);
    // `norm` mengubah nilai lama (mis. kategori "Masjid") menjadi nilai sekarang saat form dibuka
    const isi = { ...initOf(fields), ...Object.fromEntries(fields.map((f) => { const v = it[f.name] ?? initOf(fields)[f.name]; return [f.name, f.norm ? f.norm(v) : v]; })) };
    dasarRef.current = isi;
    setDipulihkan(false);
    setForm(isi);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="space-y-6">
      <form onSubmit={save} className="space-y-5 rounded-2xl bg-white p-6 shadow-sm">
        <h3 className="font-bold">{editId ? 'Edit Data' : 'Tambah Data'}</h3>
        <DrafBanner tampil={dipulihkan && kotor} onBuang={cancel} />
        <FormFields fields={fields} form={form} setForm={setForm} onFieldChange={trackBukti} />
        <div className="flex flex-wrap items-center gap-3">
          <button className="btn" disabled={busy}>{busy ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />} {editId ? 'Update' : 'Tambah'}</button>
          {editId && <button type="button" className="btn-light" onClick={cancel}>Batal</button>}
          <span className="text-sm text-slate-500">{msg}</span>
        </div>
      </form>
      <div className="divide-y rounded-2xl bg-white shadow-sm">
        {items.length === 0 && <p className="p-6 text-center text-sm text-slate-500">Belum ada data.</p>}
        {(saring ? items.filter(saring) : items).map((it) => (
          <div key={it.id} className="flex items-center justify-between gap-3 p-4">
            <div className="min-w-0 flex-1 text-sm">{renderItem(it)}</div>
            <div className="flex shrink-0 gap-2">
              <button className="btn-light" onClick={() => edit(it)} aria-label="Edit"><Pencil size={14} /></button>
              <button className="btn-light !text-red-600" onClick={() => remove(it.id)} aria-label="Hapus"><Trash2 size={14} /></button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// Riwayat perubahan transaksi kas (koleksi audit_log, tidak bisa diubah/dihapus)
function AuditList() {
  const [rows, setRows] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const load = async () => {
    setBusy(true);
    setErr('');
    try {
      const s = await getDocs(query(collection(getDb(), 'audit_log'), orderBy('waktu', 'desc'), limit(30)));
      setRows(s.docs.map((d) => ({ id: d.id, ...d.data() })));
    } catch (e) { setErr('Gagal memuat riwayat: ' + e.message); }
    setBusy(false);
  };
  const ringkas = (x, koleksi) => (koleksi && koleksi !== 'transactions'
    ? Object.entries(x).filter(([, v]) => v != null && v !== '').map(([a, v]) => `${a}: ${v}`).join(' · ') || '—'
    : `${x.tipe === 'masuk' ? '+' : '-'}${rupiah(x.jumlah)} · Kas ${x.kategoriUnit}${x.dana && x.dana !== 'Tidak terikat' ? ` (${x.dana})` : ''} · ${x.tanggal}${x.keterangan ? ` · ${x.keterangan}` : ''}`);
  const waktu = (t) => (t?.seconds ? new Date(t.seconds * 1000).toLocaleString('id-ID') : '');
  return (
    <div className="space-y-3 rounded-2xl bg-white p-4 text-sm shadow-sm">
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="btn-light" onClick={load} disabled={busy}>
          {busy && <Loader2 size={14} className="animate-spin" />} {rows ? 'Muat ulang riwayat' : 'Lihat riwayat perubahan kas'}
        </button>
        {err && <span className="text-red-600">{err}</span>}
      </div>
      {rows && (rows.length === 0
        ? <p className="text-slate-500">Belum ada riwayat.</p>
        : (
          <ul className="divide-y">
            {rows.map((r) => (
              <li key={r.id} className="py-2">
                <p className="font-semibold capitalize">{r.aksi}{r.koleksi && r.koleksi !== 'transactions' ? ` · ${r.koleksi}` : ''} <span className="font-normal normal-case text-slate-500">· {r.oleh} · {waktu(r.waktu)}</span></p>
                {r.sebelum && <p className="text-slate-500">Sebelum: {ringkas(r.sebelum, r.koleksi)}</p>}
                {r.sesudah && <p>Sesudah: {ringkas(r.sesudah, r.koleksi)}</p>}
              </li>
            ))}
          </ul>
        ))}
    </div>
  );
}

function KasTab() {
  const [trx, setTrx] = useState([]);
  const [listed, setListed] = useState(false);
  const [syncMsg, setSyncMsg] = useState('');
  const [nama, setNama] = useState('Yayasan');
  const [statusHukum, setStatusHukum] = useState('');
  const [inst, setInst] = useState([]); // lembaga & sub unit: untuk validasi penanda dan rincian laporan
  // Perbarui dokumen ringkasan yang dibaca beranda (1 baca, bukan seluruh transaksi)
  const sync = async (list, catat = false) => {
    setSyncMsg('Memperbarui ringkasan beranda…');
    try { await simpanRingkasan(list, { catat }); clearCache(); setSyncMsg('Ringkasan beranda diperbarui ✓'); }
    catch (err) { setSyncMsg('Gagal memperbarui ringkasan beranda: ' + err.message); }
  };
  // Bandingkan angka yang tampil di beranda dengan hitung ulang dari seluruh transaksi (mendeteksi selisih / pengubahan manual)
  const verifikasi = async () => {
    setSyncMsg('Memeriksa ringkasan…');
    try {
      const s = await getDoc(doc(getDb(), 'settings', 'ringkasanKas'));
      if (!s.exists()) { setSyncMsg('Ringkasan belum dibangun: klik “Bangun ulang ringkasan”.'); return; }
      const sel = bandingkanRingkasan(s.data(), trx);
      setSyncMsg(sel.length
        ? `⚠ Ringkasan beranda TIDAK cocok dengan transaksi (${sel.length} selisih; contoh ${sel[0].bidang} ${sel[0].jenis}: tercatat ${sel[0].tercatat}, seharusnya ${sel[0].seharusnya}). Klik “Bangun ulang ringkasan”.`
        : '✓ Ringkasan beranda cocok dengan seluruh transaksi.');
    } catch (err) { setSyncMsg('Gagal memeriksa: ' + err.message); }
  };
  useEffect(() => {
    getDoc(doc(getDb(), 'settings', 'profile')).then((s) => { if (s.exists()) { if (s.data().namaYayasan) setNama(s.data().namaYayasan); setStatusHukum(s.data().statusHukum || ''); } }).catch(() => {});
    getDocs(collection(getDb(), 'institutions')).then((s) => setInst(s.docs.map((d) => ({ id: d.id, ...d.data() })))).catch(() => {});
  }, []);
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-white p-4 text-sm shadow-sm">
        <button type="button" className="btn-light" disabled={!listed} onClick={() => sync(trx, true)}>Bangun ulang ringkasan</button>
        <button type="button" className="btn-light" disabled={!listed} onClick={verifikasi}>Verifikasi ringkasan</button>
        <span className="text-slate-500">{syncMsg || 'Ringkasan beranda diperbarui otomatis tiap transaksi disimpan/dihapus. Klik tombol ini sekali setelah pembaruan pertama.'}</span>
      </div>
      <CrudTab col="transactions" fields={TRX_FIELDS} sort={byTanggal} numberFields={['jumlah']} onItems={(l) => { setTrx(l); setListed(true); }} onSaved={sync} audit
        validate={(f) => validasiKas(f, inst)}
        siapkan={(d) => ({ lembagaId: idLembaga(d.unitId, inst) })}
        renderItem={(t) => (<><p className={`font-semibold ${t.tipe === 'masuk' ? 'text-emerald-700' : 'text-red-600'}`}>{t.tipe === 'masuk' ? '+' : '-'} {rupiah(t.jumlah)} · Kas {normBidang(t.kategoriUnit)}{t.unitId ? ` · ${t.unitId}` : ''} {t.bukti && <Paperclip size={12} className="ml-1 inline text-slate-400" />}</p><p className="truncate text-slate-500">{t.tanggal} · {t.keterangan}</p></>)} />
      <AuditList />
      <div className="rounded-2xl bg-white p-6 shadow-sm"><LaporanKas trx={trx} namaYayasan={nama} statusHukum={statusHukum} lembaga={inst} admin /></div>
    </div>
  );
}

const TABS = [
  { id: 'profil', label: 'Identitas', icon: Building2, grup: 'lembaga', izin: 'konten' },
  { id: 'statistik', label: 'Pengunjung', icon: BarChart3, grup: 'sistem' },
  { id: 'tampilan', label: 'Tampilan', icon: Palette, grup: 'lembaga', izin: 'konten' },
  { id: 'lembaga', label: 'Lembaga', icon: Landmark, grup: 'lembaga', izin: 'konten' },
  { id: 'pengurus', label: 'Pengurus', icon: Users, grup: 'lembaga', izin: 'konten' },
  { id: 'aset', label: 'Tanda Tangan & Stempel', icon: PenTool, grup: 'lembaga' },
  { id: 'kas', label: 'Kas', icon: Wallet, grup: 'keuangan', izin: 'kas' },
  { id: 'notulen', label: 'Notulen Rapat', icon: FileText, grup: 'konten' },
  { id: 'kepanitiaan', label: 'Kepanitiaan', icon: ClipboardList, grup: 'konten' },
  { id: 'undangan', label: 'Undangan', icon: Mail, grup: 'konten' },
  { id: 'surat', label: 'Surat', icon: ScrollText, grup: 'konten' },
  { id: 'donatur', label: 'Donatur', icon: HeartHandshake, grup: 'keuangan', izin: 'kas' },
  { id: 'program', label: 'Program & Kegiatan', icon: ClipboardList, grup: 'konten', izin: 'konten' },
  { id: 'jumat', label: 'Jadwal Jumat', icon: CalendarDays, grup: 'konten', izin: 'konten' },
  { id: 'rawatib', label: 'Imam Rawatib', icon: Users, grup: 'konten', izin: 'konten' },
  { id: 'berita', label: 'Berita', icon: Megaphone, grup: 'konten', izin: 'konten' },
  { id: 'amaliyah', label: 'Amaliyah & Dzikir', icon: BookOpen, grup: 'konten', izin: 'konten' },
  { id: 'galeri', label: 'Galeri', icon: ImageIcon, grup: 'konten', izin: 'konten' },
  { id: 'cadangan', label: 'Cadangan', icon: DatabaseBackup, grup: 'sistem' },
  { id: 'admin', label: 'Admin', icon: ShieldCheck, grup: 'sistem', pemilik: true }, // hanya pemilik
];

// Urutan & judul kelompok di menu samping
const GRUP = [
  { id: 'lembaga', label: 'Profil Yayasan' },
  { id: 'keuangan', label: 'Keuangan' },
  { id: 'konten', label: 'Kegiatan & Konten' },
  { id: 'sistem', label: 'Sistem' },
];

const TAB_ID = TABS.map((t) => t.id);
// Tab boleh dibuka bila peran mengizinkan dan (untuk tab khusus pemilik) akunnya pemilik. Hanya penjaga tampilan; rules yang menegakkan.
const tabBoleh = (t, peran, email) => !!t && (!t.pemilik || isOwnerEmail(email)) && bolehTab(t.izin, peran);

export default function AdminPage() {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  // Tab terakhir (dari #hash URL atau sessionStorage) dipulihkan saat refresh; default Identitas. Belum tampil sebelum login tervalidasi.
  const [tab, setTab] = useState(() => bacaTabAwal(TAB_ID) || 'profil');
  const [peran, setPeran] = useState('penuh'); // pemilik | penuh | bendahara | humas (penjaga tampilan; rules yang menegakkan)
  const [menuBuka, setMenuBuka] = useState(false);
  // Lompat antar modul: dari kepanitiaan ke notulen asalnya, dan sebaliknya (string kosong = tidak ada yang dipilih)
  const [fokus, setFokus] = useState({ notulen: '', kegiatan: '' });

  // Menu samping: tutup dengan Esc, dan kunci scroll halaman saat terbuka
  useEffect(() => {
    if (!menuBuka) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setMenuBuka(false); };
    window.addEventListener('keydown', onKey);
    const lama = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = lama; };
  }, [menuBuka]);

  // Simpan tab aktif (hash URL + sessionStorage) setelah login tervalidasi, supaya refresh membuka tab yang sama
  useEffect(() => { if (ready) simpanTab(tab); }, [tab, ready]);

  const pilihTab = (id) => { setFokus({ notulen: '', kegiatan: '' }); setTab(id); setMenuBuka(false); window.scrollTo({ top: 0 }); };
  const bukaNotulen = (id) => { setFokus({ notulen: id, kegiatan: '' }); setTab('notulen'); setMenuBuka(false); window.scrollTo({ top: 0 }); };
  const bukaKegiatan = (id) => { setFokus({ notulen: '', kegiatan: id }); setTab('kepanitiaan'); setMenuBuka(false); window.scrollTo({ top: 0 }); };

  useEffect(() => {
    let batal = false;
    const unsub = onAuthStateChanged(getAuthInstance(), async (u) => {
      if (!u) { router.replace('/login'); return; }
      const ok = u.emailVerified && await cekAdmin(u);
      if (batal) return;
      if (!ok) { signOut(getAuthInstance()).finally(() => router.replace('/login')); }
      else {
        const pr = await peranAdmin(u);
        if (batal) return;
        setPeran(pr);
        aturLingkup(u.uid); // draf isian terikat ke akun ini; harus diatur sebelum komponen form dipasang
        // pertahankan tab terakhir bila peran ini boleh membukanya; bila tidak, buka tab pertama yang boleh
        setTab((cur) => (tabBoleh(TABS.find((x) => x.id === cur), pr, u.email) ? cur : (TABS.find((x) => tabBoleh(x, pr, u.email))?.id || cur)));
        try { localStorage.setItem('ybmg_no_stat', '1'); } catch (e) { /* abaikan */ } // browser admin tidak dihitung sebagai pengunjung
        setUser(u); setReady(true);
      }
    });
    return () => { batal = true; unsub(); };
  }, [router]);

  if (!ready) {
    return <div className="flex min-h-screen items-center justify-center"><Loader2 className="animate-spin text-brand-700" /></div>;
  }

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-4 py-3">
          <div className="flex min-w-0 items-center gap-2">
            <button type="button" className="btn-light shrink-0" aria-label="Buka menu" aria-expanded={menuBuka} aria-controls="menu-admin" onClick={() => setMenuBuka(true)}>
              <Menu size={18} />
            </button>
            <div className="min-w-0 leading-tight">
              <h1 className="truncate font-bold text-brand-800">Dashboard Admin</h1>
              <p className="truncate text-xs text-slate-500">{TABS.find((t) => t.id === tab)?.label}</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <span className="hidden text-xs text-slate-500 sm:block">{user?.email}</span>
            <Link href="/" className="btn-light" aria-label="Beranda"><Home size={14} /></Link>
            <button className="btn-light" aria-label="Keluar" onClick={async () => { hapusSemuaDraf(); await signOut(getAuthInstance()); router.replace('/login'); }}><LogOut size={14} /> <span className="hidden sm:inline">Keluar</span></button>
          </div>
        </div>
      </header>

      {/* Menu samping (hamburger): daftar menu urut dari atas ke bawah */}
      {menuBuka && (
        <div className="fixed inset-0 z-40">
          <button type="button" aria-label="Tutup menu" className="absolute inset-0 bg-black/40" onClick={() => setMenuBuka(false)} />
          <nav id="menu-admin" aria-label="Menu admin" className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col bg-white shadow-xl">
            <div className="flex items-center justify-between border-b px-4 py-3">
              <span className="font-bold text-brand-800">Menu</span>
              <button type="button" className="btn-light" aria-label="Tutup menu" onClick={() => setMenuBuka(false)}><X size={16} /></button>
            </div>
            <div className="flex-1 space-y-4 overflow-y-auto p-3">
              {GRUP.map((g) => {
                const items = TABS.filter((t) => t.grup === g.id && (!t.pemilik || isOwnerEmail(user?.email)) && bolehTab(t.izin, peran));
                if (!items.length) return null;
                return (
                  <section key={g.id} aria-label={g.label}>
                    <h2 className="px-3 pb-1 text-xs font-semibold uppercase tracking-wide text-slate-400">{g.label}</h2>
                    <ul className="space-y-1">
                      {items.map((t) => (
                        <li key={t.id}>
                          <button type="button" onClick={() => pilihTab(t.id)} aria-current={tab === t.id ? 'page' : undefined}
                            className={`flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left text-sm font-medium ${tab === t.id ? 'bg-brand-700 text-white' : 'text-slate-700 hover:bg-slate-100'}`}>
                            <t.icon size={18} /> {t.label}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </section>
                );
              })}
            </div>
            <div className="truncate border-t px-4 py-3 text-xs text-slate-500">{user?.email}</div>
          </nav>
        </div>
      )}
      <main className="mx-auto max-w-5xl space-y-6 px-4 py-6">
        {tab === 'profil' && <ProfileTab />}
        {tab === 'statistik' && <AdminStatistik />}
        {tab === 'tampilan' && <TampilanTab />}
        {tab === 'lembaga' && (
          <>
            <p className="rounded-xl bg-brand-50 p-4 text-sm text-brand-900">
              Yayasan bergerak di bidang <b>keagamaan, sosial, dan kemanusiaan</b>; tiap lembaga masuk ke salah satu bidang itu (kolom “Bidang”), dan bidang inilah yang menentukan kas. Lembaga utama dapat memiliki <b>sub unit</b>: pilih lembaga induknya di kolom “Sub unit dari”; sub unit memakai kas induknya. Jenis <b>Usaha</b> hanya untuk sub unit di bawah lembaga bidang <b>{USAHA_DI.join(' / ')}</b> (mis. Masjid), karena yayasan tidak untuk usaha. Nama harus unik karena dipakai sebagai penanda di berita, kegiatan, dan kas.
            </p>
            <CrudTab col="institutions" fields={INST_FIELDS} sort={byUrutan} susun={urutkanLembaga} numberFields={['urutan']}
              siapkan={siapkanLembaga} validate={(f, id, list) => validasiLembaga(f, list, id)} cegahHapus={blokirHapus}
              renderItem={(i) => (
                <div className={i._anak ? 'ml-5 border-l-2 border-brand-100 pl-3' : ''}>
                  <p className="font-semibold">
                    {i._anak && <span className="mr-1 text-slate-400">↳</span>}{i.namaLembaga}{' '}
                    <span className="text-xs text-brand-700">({i._anak ? 'Sub unit' : i.kategori})</span>
                    {i.jenis === 'Usaha' && <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">Usaha</span>}
                  </p>
                  <p className="truncate text-slate-500">{i.programUnggulan}</p>
                </div>
              )} />
          </>
        )}
        {tab === 'pengurus' && (
          <CrudTab col="board_members" fields={BOARD_FIELDS} sort={byUrutan} numberFields={['urutan']}
            renderItem={(m) => (<><p className="font-semibold">#{m.urutan} {m.nama}</p><p className="text-slate-500">{m.jabatan} · {m.divisi}</p></>)} />
        )}
        {tab === 'kas' && <KasTab />}
        {tab === 'notulen' && <AdminNotulen key={fokus.notulen || 'daftar'} awalId={fokus.notulen} onBukaKepanitiaan={bukaKegiatan} />}
        {tab === 'kepanitiaan' && <AdminKepanitiaan key={fokus.kegiatan || 'daftar'} awalId={fokus.kegiatan} onBukaNotulen={bukaNotulen} />}
        {tab === 'undangan' && <AdminUndangan />}
        {tab === 'surat' && <AdminSurat />}
        {tab === 'aset' && <AdminAset isOwner={isOwnerEmail(user?.email)} />}
        {tab === 'donatur' && <AdminDonatur />}
        {tab === 'program' && <ProgramTab />}
        {tab === 'jumat' && <JumatTab />}
        {tab === 'rawatib' && (
          <CrudTab col="jadwal_rawatib" fields={RWT_FIELDS} sort={byWaktu} validate={(f, id, list) => validasiRawatib(f, list, id)}
            renderItem={(r) => (<><p className="font-semibold">{r.waktu} · {r.imam}</p><p className="text-slate-500">{r.lembaga || MASJID_UTAMA} · {r.hari?.length ? HARI_PEKAN.filter(([v]) => r.hari.includes(v)).map(([, l]) => l).join(', ') : 'Setiap hari'}{r.badal ? ` · Badal: ${r.badal}` : ''}</p></>)} />
        )}
        {tab === 'berita' && (
          <CrudTab col="announcements" fields={ANN_FIELDS} sort={byTanggal}
            renderItem={(a) => (<><p className="font-semibold">{a.sematkan === 'Ya' && '📌 '}{a.judul}</p><p className="truncate text-slate-500">{a.tanggal} · {a.lembaga || 'Umum'}</p><div className="mt-1"><BagikanPengumuman pengumuman={a} kecil /></div></>)} />
        )}
        {tab === 'amaliyah' && (
          <>
            <p className="rounded-xl bg-brand-50 p-4 text-sm text-brand-900">
              Unggah PDF wirid, dzikir, atau doa. Pengunjung bisa <b>membaca langsung</b> atau <b>mengunduh</b>. Berkas disimpan di Cloudinary, jadi kecilkan ukuran PDF (idealnya di bawah 3 MB) agar kuota gratis awet. Agar bagian ini muncul di beranda, aktifkan <b>“Tampilkan bagian Amaliyah dan Dzikir”</b> di tab Tampilan.
            </p>
            <CrudTab col="amaliyah" fields={AMAL_FIELDS} sort={byUrutan} numberFields={['urutan']} validate={validasiAmal}
              renderItem={(a) => (<><p className="font-semibold">{a.tampil === 'Tidak' && '🚫 '}{a.judul}</p><p className="truncate text-slate-500">{a.kategori || 'Lainnya'}{a.urutan ? ` · urutan ${a.urutan}` : ''}</p>{pdfAman(a.pdfUrl) && <a href={pdfAman(a.pdfUrl)} target="_blank" rel="noopener noreferrer" className="text-xs font-semibold text-brand-700 hover:underline">Lihat PDF</a>}</>)} />
          </>
        )}
        {tab === 'cadangan' && <AdminCadangan isOwner={isOwnerEmail(user?.email)} />}
        {tab === 'admin' && isOwnerEmail(user?.email) && <AdminAkses />}
        {tab === 'galeri' && <GaleriTab />}
      </main>
    </div>
  );
}
