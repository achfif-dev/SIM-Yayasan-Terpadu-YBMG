// Penyambung otomatis: keputusan kepanitiaan di Notulen Rapat → dokumen `panitia` (kepanitiaan kegiatan).
// Satu tombol "Terapkan" menulis, dalam SATU writeBatch (atomik: semua berhasil atau tidak ada yang tertulis):
//   1. dokumen `panitia` (dibuat dengan ID tetap `n_<notulenId>_<keputusanId>`, atau diperbarui susunan & RAB-nya),
//   2. tanda "sudah diterapkan" pada keputusan di dokumen `notulen` (+ daftar kegiatanTerkait),
//   3. jejak di `audit_log` (siapa & kapan).
// Idempoten: menerapkan ulang tidak membuat kegiatan ganda dan tidak menghapus nama yang sudah diisi (lihat gabungStruktur).
// Data dibaca ULANG dari Firestore saat diterapkan (bukan dari tampilan), jadi hasilnya selalu sesuai notulen yang tersimpan.
import { doc, getDoc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { getDb } from './firebase';
import { emailSaya, isiLog, refLog, uidSaya } from './audit';
import { idKegiatanNotulen, kegiatanTerkaitDari, lengkapiNotulen, rencanaPenerapan, ringkasTeks, validasiPenerapan } from './notulen';

export async function terapkanKeputusan({ notulenId, keputusanId }) {
  if (!notulenId) throw new Error('Simpan notulen dulu sebelum menerapkan keputusan.');
  const db = getDb();
  const nRef = doc(db, 'notulen', notulenId);
  const nSnap = await getDoc(nRef);
  if (!nSnap.exists()) throw new Error('Notulen belum tersimpan. Simpan dulu, lalu terapkan.');
  const n = lengkapiNotulen({ id: nSnap.id, ...nSnap.data() });
  const idx = n.keputusan.findIndex((x) => x.id === keputusanId);
  if (idx < 0) throw new Error('Keputusan belum tersimpan. Simpan notulen dulu, lalu terapkan.');
  const k = n.keputusan[idx];
  const salah = validasiPenerapan(n, k);
  if (salah) throw new Error(salah);

  const kegiatanId = k.mode === 'ubah' ? k.targetId : idKegiatanNotulen(notulenId, k.id);
  const kRef = doc(db, 'panitia', kegiatanId);
  const kSnap = await getDoc(kRef);
  if (k.mode === 'ubah' && !kSnap.exists()) throw new Error('Kegiatan yang dituju sudah tidak ada (mungkin dihapus).');
  const kegiatanAda = kSnap.exists() ? { id: kSnap.id, ...kSnap.data() } : null;

  const rencana = rencanaPenerapan({ notulen: n, keputusan: k, kegiatanAda, notulenId });
  const me = emailSaya();
  const nama = rencana.baru ? rencana.data.nama : (kegiatanAda?.nama || k.targetNama || '');
  const ringkas = ringkasTeks(rencana.ringkas);

  const batch = writeBatch(db);
  if (rencana.baru) batch.set(kRef, { ...rencana.data, createdAt: serverTimestamp(), createdBy: uidSaya(), updatedAt: serverTimestamp(), updatedBy: uidSaya() }); // dokumen panitia bisa publik: stempel = UID, bukan email
  else batch.update(kRef, { ...rencana.data, updatedAt: serverTimestamp(), updatedBy: uidSaya() });

  // String biasa (bukan serverTimestamp): Firestore tidak mengizinkan serverTimestamp di dalam array.
  const baru = { ...k, targetNama: k.mode === 'ubah' ? nama : k.targetNama, diterapkan: { kegiatanId, kegiatanNama: nama, pada: new Date().toISOString(), oleh: me, ringkas } };
  const keputusan = n.keputusan.map((x, i) => (i === idx ? baru : x));
  batch.update(nRef, { keputusan, kegiatanTerkait: kegiatanTerkaitDari({ ...n, keputusan }), updatedAt: serverTimestamp(), updatedBy: me });

  // Nilai log dibuat datar (teks) supaya terbaca di Riwayat Kas (AuditList menampilkan "kunci: nilai").
  batch.set(refLog(), isiLog({
    koleksi: 'panitia', aksi: rencana.baru ? 'buat dari notulen' : 'ubah dari notulen', docId: kegiatanId, sumber: 'notulen',
    sesudah: { kegiatan: nama, notulen: `${n.judul} (${n.tanggal})`, hasil: ringkas },
  }));
  await batch.commit();
  return { kegiatanId, kegiatanNama: nama, baru: rencana.baru, ringkas, keputusan: baru };
}
