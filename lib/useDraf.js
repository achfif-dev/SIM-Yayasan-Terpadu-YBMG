import { useEffect, useRef } from 'react';
import { bacaDraf, hapusDraf, simpanDraf } from './draf';

// Baca draf SEKALI saat komponen dipasang (nilainya stabil selama komponen hidup).
// Dipakai di initializer useState, jadi komponen langsung terbuka dengan isian terakhir.
export function useDrafAwal(kunci) {
  const r = useRef(undefined);
  if (r.current === undefined) r.current = bacaDraf(kunci);
  return r.current;
}

// Simpan `isi` ke draf selama `kotor` (isian berbeda dari keadaan tersimpan); hapus draf bila tidak lagi kotor.
// - Ditunda ±300 ms agar mengetik tidak menulis tiap tombol, tetapi SELALU ditulis segera saat halaman
//   disembunyikan/di-refresh (pagehide) atau saat komponen dilepas (pindah tab), jadi ketikan terakhir tidak hilang.
// - aktif=false: jangan menulis apa pun (mis. data server belum selesai dimuat).
// - `kunci` boleh berubah (mis. dokumen baru yang baru pertama kali disimpan): draf berikutnya ditulis ke kunci baru.
// Mengembalikan { buang }: hapus draf sekarang dan jangan menulis lagi (untuk alur hapus dokumen, saat komponen akan dilepas).
export function useDraf(kunci, isi, kotor, aktif = true, tunda = 300) {
  const ref = useRef({});
  ref.current = { kunci, isi, kotor, aktif };
  const dibuang = useRef(false);
  const tulis = useRef(() => {
    const { kunci: k, isi: i, kotor: d, aktif: a } = ref.current;
    if (!a) return;
    if (dibuang.current || !d) hapusDraf(k); else simpanDraf(k, i);
  });

  useEffect(() => {
    const t = setTimeout(() => tulis.current(), tunda);
    return () => clearTimeout(t);
  }); // sengaja tanpa deps: jalan tiap render, timer lama dibatalkan

  useEffect(() => {
    const sekarang = () => tulis.current();
    const saatSembunyi = () => { if (document.visibilityState === 'hidden') sekarang(); };
    window.addEventListener('pagehide', sekarang);
    document.addEventListener('visibilitychange', saatSembunyi);
    return () => {
      window.removeEventListener('pagehide', sekarang);
      document.removeEventListener('visibilitychange', saatSembunyi);
      sekarang(); // komponen dilepas (pindah tab / kembali ke daftar)
    };
  }, []);
  return { buang: () => { dibuang.current = true; hapusDraf(ref.current.kunci); } };
}
