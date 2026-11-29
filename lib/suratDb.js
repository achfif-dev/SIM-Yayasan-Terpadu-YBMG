// Akses Firestore untuk surat. Setiap perubahan ditulis BERSAMA jejak audit-nya (satu writeBatch / transaksi),
// sehingga tidak ada surat yang berubah, terbit, atau terhapus tanpa jejak (lihat lib/audit.js & firestore.rules).
import { collection, doc, getDocs, limit, orderBy, query, runTransaction, serverTimestamp, startAfter, writeBatch } from 'firebase/firestore';
import { getDb } from './firebase';
import { emailSaya, isiLog, refLog } from './audit';
import { formatNomor, kunciCounter, ringkasLog, tahunSurat } from './surat';

export const KOLEKSI_SURAT = 'surat';
export const KOLEKSI_NOMOR = 'surat_nomor';
export const HALAMAN = 40;

// Metadata server dibuang dulu: Timestamp yang melewati JSON.stringify berubah menjadi objek biasa {seconds, nanoseconds}
const bersihkan = (s) => {
  const { id: _id, createdAt: _ca, createdBy: _cb, updatedAt: _ua, updatedBy: _ub, ...isi } = s; // eslint-disable-line no-unused-vars
  return JSON.parse(JSON.stringify(isi)); // juga membuang `undefined`, yang ditolak Firestore
};

// Daftar surat terbaru dulu (menurut tanggal surat). `setelah` = dokumen terakhir halaman sebelumnya.
export async function muatSurat(setelah = null) {
  const q = setelah
    ? query(collection(getDb(), KOLEKSI_SURAT), orderBy('tanggalSurat', 'desc'), startAfter(setelah), limit(HALAMAN))
    : query(collection(getDb(), KOLEKSI_SURAT), orderBy('tanggalSurat', 'desc'), limit(HALAMAN));
  const snap = await getDocs(q);
  return { items: snap.docs.map((d) => ({ id: d.id, ...d.data() })), terakhir: snap.docs[snap.docs.length - 1] || null, habis: snap.docs.length < HALAMAN };
}

// Simpan surat baru / perubahan + jejak audit. Mengembalikan ID dokumen.
// Untuk surat bernomor OTOMATIS, `nomor` dan `nomorUrut` TIDAK ikut ditulis di sini: hanya terbitkanNomor() yang boleh
// mengubahnya, supaya salinan lama yang masih terbuka di layar tidak menimpa nomor yang baru saja diterbitkan.
export async function simpanSurat({ id, data, lama = null }) {
  const db = getDb();
  const me = emailSaya();
  const isi = bersihkan(data);
  const ref = id ? doc(db, KOLEKSI_SURAT, id) : doc(collection(db, KOLEKSI_SURAT));
  const b = writeBatch(db);
  if (id) {
    if (isi.nomorMode === 'otomatis') { delete isi.nomor; delete isi.nomorUrut; }
    b.update(ref, { ...isi, updatedAt: serverTimestamp(), updatedBy: me });
  } else {
    b.set(ref, { ...isi, nomor: isi.nomorMode === 'otomatis' ? '' : isi.nomor || '', nomorUrut: 0, createdAt: serverTimestamp(), createdBy: me, updatedAt: serverTimestamp(), updatedBy: me });
  }
  b.set(refLog(), isiLog({ koleksi: KOLEKSI_SURAT, aksi: id ? 'ubah' : 'tambah', docId: ref.id, sebelum: lama ? ringkasLog(lama) : null, sesudah: ringkasLog(isi), sumber: 'surat' }));
  await b.commit();
  return ref.id;
}

// Terbitkan nomor berikutnya (atomik): baca penghitung → +1 → tulis penghitung, surat (nomor, status Final), dan audit
// dalam SATU transaksi. Dua admin yang menerbitkan bersamaan tidak akan mendapat nomor yang sama (transaksi diulang
// otomatis bila penghitung berubah), dan aturan Firestore menolak penghitung yang naik selain +1.
// Nomor yang sudah terbit tidak dipakai ulang walau suratnya dihapus (celah nomor tercatat di audit_log).
export async function terbitkanNomor({ id, data }) {
  const db = getDb();
  const me = emailSaya();
  const tahun = tahunSurat(data.tanggalSurat);
  if (!tahun) throw new Error('Tanggal surat belum valid.');
  const kode = String(data.kodeSurat || '').trim();
  const kunci = kunciCounter(tahun, kode);
  const refNomor = doc(db, KOLEKSI_NOMOR, kunci);
  const refSurat = id ? doc(db, KOLEKSI_SURAT, id) : doc(collection(db, KOLEKSI_SURAT));
  const isi = bersihkan(data);
  return runTransaction(db, async (tx) => {
    // Semua pembacaan harus mendahului penulisan di dalam transaksi
    const c = await tx.get(refNomor);
    const s = id ? await tx.get(refSurat) : null;
    if (s?.exists() && Number(s.data().nomorUrut) > 0) throw new Error(`Surat ini sudah bernomor ${s.data().nomor}.`);
    const urut = (c.exists() ? Number(c.data().terakhir) || 0 : 0) + 1;
    const nomor = formatNomor({ urut, kode, tanggal: data.tanggalSurat, pola: data.polaNomor });
    if (c.exists()) tx.update(refNomor, { terakhir: urut, diperbarui: serverTimestamp(), oleh: me });
    else tx.set(refNomor, { terakhir: urut, kode, tahun: Number(tahun), diperbarui: serverTimestamp(), oleh: me });
    const final = { ...isi, nomor, nomorUrut: urut, nomorKunci: kunci, status: 'Final' };
    if (s?.exists()) tx.update(refSurat, { ...final, updatedAt: serverTimestamp(), updatedBy: me });
    else tx.set(refSurat, { ...final, createdAt: serverTimestamp(), createdBy: me, updatedAt: serverTimestamp(), updatedBy: me });
    tx.set(refLog(), isiLog({ koleksi: KOLEKSI_SURAT, aksi: 'terbitkan nomor', docId: refSurat.id, sebelum: s?.exists() ? ringkasLog(s.data()) : null, sesudah: ringkasLog(final), sumber: 'surat' }));
    return { id: refSurat.id, nomor, urut };
  });
}

export async function hapusSurat({ id, lama }) {
  const db = getDb();
  const b = writeBatch(db);
  b.delete(doc(db, KOLEKSI_SURAT, id));
  b.set(refLog(), isiLog({ koleksi: KOLEKSI_SURAT, aksi: 'hapus', docId: id, sebelum: ringkasLog(lama), sumber: 'surat' }));
  await b.commit();
}
