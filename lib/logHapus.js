// ID log penghapusan yang bisa DITEBAK oleh firestore.rules (tanpa bergantung pada data dokumen yang sudah hilang).
// Aturan `transactions` mewajibkan salah satu dari ID ini ikut tertulis di batch/transaksi yang sama, dengan `waktu` = waktu server.
// Tiga ID cukup: satu transaksi hanya dihapus lagi bila sebelumnya dipulihkan dari cadangan dengan ID yang sama.
export const PREFIKS_LOG_HAPUS = ['hapus_', 'hapus2_', 'hapus3_'];

// sudahAda(idLog) → Promise<boolean>. Murni (tanpa Firebase) supaya mudah diuji dan bisa dipakai di dalam runTransaction.
export async function pilihIdLogHapus(docId, sudahAda) {
  for (const p of PREFIKS_LOG_HAPUS) {
    const id = p + docId;
    // eslint-disable-next-line no-await-in-loop
    if (!(await sudahAda(id))) return id;
  }
  throw new Error('Transaksi ini sudah berkali-kali dihapus dan dipulihkan; hubungi pemilik untuk membersihkan riwayatnya.');
}
