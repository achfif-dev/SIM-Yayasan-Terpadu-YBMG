// Konfirmasi di dalam halaman (pengganti window.confirm yang sering diblokir di PWA/WebView).
// tanya(pesan) → Promise<boolean>. Tampilannya digambar oleh <KonfirmasiHost /> (components/KonfirmasiHost.jsx) yang dipasang
// di app/layout.js. Bila host belum terpasang, jatuh ke window.confirm.
let pemicu = null;

export function pasangKonfirmasi(fn) {
  pemicu = fn;
  return () => { if (pemicu === fn) pemicu = null; };
}

export function tanya(pesan, { ya = 'Ya', batal = 'Batal' } = {}) {
  return new Promise((res) => {
    if (pemicu) { pemicu({ pesan, ya, batal, res }); return; }
    res(typeof window !== 'undefined' && typeof window.confirm === 'function' ? window.confirm(pesan) : false);
  });
}
