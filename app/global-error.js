'use client';

// Sementara untuk diagnosis: menampilkan pesan error asli di layar (bukan "This page couldn't load").
// Hapus file ini setelah masalah ketemu dan diperbaiki.
export default function GlobalError({ error, reset }) {
  const pesan = String((error && error.message) || error || 'Tidak diketahui');
  const jejak = String((error && error.stack) || '').slice(0, 1800);
  return (
    <html lang="id">
      <body style={{ fontFamily: 'system-ui, sans-serif', padding: 16 }}>
        <h2 style={{ fontSize: 18, fontWeight: 700 }}>Terjadi kesalahan</h2>
        <p style={{ fontSize: 13, color: '#555' }}>Foto/screenshot layar ini dan kirimkan.</p>
        <pre style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word', fontSize: 12, background: '#f3f4f6', padding: 12, borderRadius: 8 }}>
          {pesan}
          {'\n\n'}
          {jejak}
        </pre>
        <button type="button" onClick={() => reset()} style={{ padding: '8px 14px', borderRadius: 8, border: '1px solid #ccc' }}>
          Coba lagi
        </button>
      </body>
    </html>
  );
}
