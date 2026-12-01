// Pembersihan email admin yang terlanjur tersimpan di dokumen yang TERBACA PUBLIK (createdBy / updatedBy).
// Mulai sekarang stempel itu berisi UID (lib/audit.js → uidSaya); alat ini menghapus nilai email dari dokumen lama.
// Hanya untuk pemilik (tab Admin). Transaksi kas dibersihkan BERSAMA jejak auditnya, karena firestore.rules mewajibkannya.
import { collection, deleteField, doc, getDocs, writeBatch } from 'firebase/firestore';
import { getDb } from './firebase';
import { isiLog, refLog } from './audit';
import { bagiBatch } from './cadangan';
import { bentukLog } from './donasiKas';

// Koleksi yang terbaca publik dan pernah diberi stempel email. `panitia` ikut membawa subkoleksi `kas`.
export const KOLEKSI_PUBLIK = ['transactions', 'announcements', 'events', 'gallery', 'institutions', 'board_members', 'routine_events', 'panitia'];

const adalahEmail = (v) => typeof v === 'string' && v.includes('@');
// Nama field stempel yang masih berisi email (murni; mudah diuji)
export const kolomEmail = (d) => ['createdBy', 'updatedBy'].filter((k) => adalahEmail(d?.[k]));
const hapusKolom = (kol) => Object.fromEntries(kol.map((k) => [k, deleteField()]));

export async function bersihkanEmailPublik() {
  const db = getDb();
  const kelompok = []; // tiap elemen = tulisan yang harus satu batch
  let jumlah = 0;
  for (const kid of KOLEKSI_PUBLIK) {
    // eslint-disable-next-line no-await-in-loop
    const s = await getDocs(collection(db, kid));
    for (const d of s.docs) {
      const data = d.data();
      const kol = kolomEmail(data);
      if (kol.length) {
        jumlah += 1;
        if (kid === 'transactions') {
          const logRef = refLog();
          kelompok.push([
            { tipe: 'update', ref: d.ref, data: { ...hapusKolom(kol), logId: logRef.id } },
            { tipe: 'set', ref: logRef, data: isiLog({ koleksi: 'transactions', aksi: 'bersihkan stempel email', docId: d.id, sesudah: bentukLog(data), sumber: 'privasi' }) },
          ]);
        } else kelompok.push([{ tipe: 'update', ref: d.ref, data: hapusKolom(kol) }]);
      }
      if (kid === 'panitia') {
        // eslint-disable-next-line no-await-in-loop
        const ks = await getDocs(collection(db, 'panitia', d.id, 'kas'));
        ks.docs.forEach((x) => {
          const k2 = kolomEmail(x.data());
          if (k2.length) { jumlah += 1; kelompok.push([{ tipe: 'update', ref: x.ref, data: hapusKolom(k2) }]); }
        });
      }
    }
  }
  for (const grup of bagiBatch(kelompok, 400)) {
    const b = writeBatch(db);
    grup.forEach((t) => (t.tipe === 'set' ? b.set(t.ref, t.data) : b.update(t.ref, t.data)));
    // eslint-disable-next-line no-await-in-loop
    await b.commit();
  }
  if (jumlah > 0) {
    const b = writeBatch(db);
    b.set(refLog(), isiLog({ koleksi: '(privasi)', aksi: `hapus email admin dari ${jumlah} dokumen publik`, docId: '-', sumber: 'privasi' }));
    await b.commit();
  }
  return jumlah;
}
