// Ringkasan kas (agregat) agar beranda cukup membaca 1 dokumen, bukan seluruh koleksi transactions.
// Disimpan di Firestore: settings/ringkasanKas. Diperbarui otomatis oleh Admin → Kas setiap
// transaksi ditambah / diedit / dihapus (atau lewat tombol "Bangun ulang ringkasan").
import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { getDb } from './firebase';
import { isiLog, refLog } from './audit';
import { BIDANG, normBidang } from './bidang';

const kosong = () => Object.fromEntries(BIDANG.map((u) => [u, { masuk: 0, keluar: 0 }]));

// Fungsi murni: { total: {unit: {masuk, keluar}}, bulan: {'YYYY-MM' | 'tanpa-tanggal': {unit: {...}}}, jumlah }
export function hitungRingkasan(trx) {
  const total = kosong();
  const bulan = {};
  trx.forEach((t) => {
    const u = normBidang(t.kategoriUnit); // nama kategori lama dipetakan ke bidang sekarang
    if (!total[u]) return;
    const k = /^\d{4}-\d{2}/.test(String(t.tanggal || '')) ? String(t.tanggal).slice(0, 7) : 'tanpa-tanggal';
    if (!bulan[k]) bulan[k] = kosong();
    const f = t.tipe === 'masuk' ? 'masuk' : 'keluar';
    const v = Number(t.jumlah) || 0;
    total[u][f] += v;
    bulan[k][u][f] += v;
  });
  return { total, bulan, jumlah: trx.length };
}

// Bandingkan dokumen ringkasan yang tersimpan dengan hasil hitung ulang dari transaksi. [] = cocok.
export function bandingkanRingkasan(ring, trx) {
  const hitung = hitungRingkasan(trx);
  const selisih = [];
  BIDANG.forEach((u) => {
    ['masuk', 'keluar'].forEach((f) => {
      const tercatat = Number(ring?.total?.[u]?.[f]) || 0;
      const seharusnya = hitung.total[u][f];
      if (tercatat !== seharusnya) selisih.push({ bidang: u, jenis: f, tercatat, seharusnya });
    });
  });
  const jc = Number(ring?.jumlah) || 0;
  if (jc !== hitung.jumlah) selisih.push({ bidang: '-', jenis: 'jumlah transaksi', tercatat: jc, seharusnya: hitung.jumlah });
  return selisih;
}

// Bentuk datar (teks) untuk jejak audit; AuditList menampilkan "kunci: nilai"
export const ringkasLogRingkasan = (r) => ({
  jumlah: r.jumlah,
  ...Object.fromEntries(Object.entries(r.total).map(([u, v]) => [u, `masuk ${v.masuk} · keluar ${v.keluar}`])),
});

// catat=true: tulis jejak audit dalam batch yang sama (dipakai untuk "Bangun ulang" manual dan pemulihan cadangan).
// Sinkronisasi rutin setelah tiap transaksi tidak dicatat: transaksinya sendiri sudah punya jejak, dan angkanya turunan murni.
export async function simpanRingkasan(trx, { catat = false, sumber = 'kas' } = {}) {
  const db = getDb();
  const r = hitungRingkasan(trx);
  const b = writeBatch(db);
  b.set(doc(db, 'settings', 'ringkasanKas'), { ...r, updatedAt: serverTimestamp() });
  if (catat) b.set(refLog(), isiLog({ koleksi: 'settings', aksi: 'bangun ulang ringkasan', docId: 'ringkasanKas', sesudah: ringkasLogRingkasan(r), sumber }));
  await b.commit();
}
