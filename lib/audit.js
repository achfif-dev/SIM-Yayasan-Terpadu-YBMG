// Pembantu jejak audit. Dokumen log ditulis dalam writeBatch yang SAMA dengan perubahan datanya, jadi tidak ada
// perubahan tanpa jejak (dan sebaliknya). firestore.rules mewajibkan `oleh` = email akun yang sedang login dan
// `waktu` = waktu server, sehingga log tidak bisa dipalsukan dari klien.
import { collection, doc, getDoc, serverTimestamp } from 'firebase/firestore';
import { getAuthInstance, getDb } from './firebase';
import { pilihIdLogHapus } from './logHapus';

export const emailSaya = () => String(getAuthInstance().currentUser?.email || '').toLowerCase();
export const refLog = () => doc(collection(getDb(), 'audit_log'));
export const isiLog = ({ koleksi, aksi, docId, sebelum = null, sesudah = null, sumber = '' }) => ({
  koleksi, aksi, docId, sebelum, sesudah, oleh: emailSaya(), waktu: serverTimestamp(), ...(sumber ? { sumber } : {}),
});

// Penanda pelaku untuk dokumen yang TERBACA PUBLIK (createdBy/updatedBy): UID, bukan email, supaya email admin tidak bisa dipanen.
// Email lengkap tetap tercatat di `audit_log.oleh` (hanya admin yang bisa membaca).
export const uidSaya = () => String(getAuthInstance().currentUser?.uid || '');
export const refLogId = (id) => doc(getDb(), 'audit_log', id);
// ID log penghapusan yang dikenali firestore.rules (lihat lib/logHapus.js)
export const pilihLogHapus = (docId) => pilihIdLogHapus(docId, async (lid) => (await getDoc(refLogId(lid))).exists());
