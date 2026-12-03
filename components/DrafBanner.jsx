'use client';

// Pemberitahuan kecil: isian di bawahnya dipulihkan dari draf (mis. setelah halaman di-refresh).
// `tampil` = draf dipulihkan DAN masih berbeda dari data tersimpan; `onBuang` mengembalikan isian ke data tersimpan.
export default function DrafBanner({ tampil, onBuang }) {
  if (!tampil) return null;
  return (
    <div role="status" className="flex flex-wrap items-center gap-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
      <span className="min-w-0 flex-1">Isian yang belum disimpan dipulihkan setelah halaman dimuat ulang. Tekan tombol simpan agar tidak hilang.</span>
      <button type="button" className="btn-light shrink-0" onClick={onBuang}>Buang draf</button>
    </div>
  );
}
