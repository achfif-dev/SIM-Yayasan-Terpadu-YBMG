'use client';

import { useEffect, useState } from 'react';
import { Download, FileText, Loader2, Share2 } from 'lucide-react';
import { bagikanPdf, bisaBagikanFile, unduhBlob } from '../lib/bagikan';

// buat: async () => ({ blob, nama }). PDF dibuat dulu, baru dibagikan lewat ketukan kedua
// (browser HP hanya mengizinkan "bagikan file" tepat setelah ketukan pengguna).
// buatWord (opsional): async () => ({ blob, nama }) berformat .docx; tombolnya langsung mengunduh (tanpa langkah bagikan).
export default function PdfAksi({ buat, buatWord = null, teks = '', versi = '', label = 'Buat PDF' }) {
  const [busy, setBusy] = useState(false);
  const [file, setFile] = useState(null);
  const [msg, setMsg] = useState('');
  const [busyWord, setBusyWord] = useState(false);
  const [msgWord, setMsgWord] = useState('');
  useEffect(() => { setFile(null); setMsg(''); setMsgWord(''); }, [versi]);

  const siapkan = async () => {
    setBusy(true);
    setMsg('');
    try { setFile(await buat()); } catch (e) { setMsg(`Gagal membuat PDF: ${e.message}`); }
    setBusy(false);
  };
  const bagikan = async () => {
    const r = await bagikanPdf(file.blob, file.nama, teks);
    if (r === 'diunduh') setMsg('Browser ini tidak bisa membagikan file langsung, jadi PDF diunduh. Lampirkan dari folder Unduhan saat mengirim di WhatsApp.');
    else if (r === 'dibagikan') setMsg('');
  };
  const unduhWord = async () => {
    setBusyWord(true);
    setMsgWord('');
    try {
      const r = await buatWord();
      unduhBlob(r.blob, r.nama);
      setMsgWord(`${r.nama} · ${Math.max(1, Math.round(r.blob.size / 1024))} KB`);
    } catch (e) { setMsgWord(`Gagal membuat Word: ${e.message}`); }
    setBusyWord(false);
  };
  const tombolWord = buatWord && (
    <button type="button" className="btn-light" onClick={unduhWord} disabled={busyWord}>
      {busyWord ? <Loader2 size={14} className="animate-spin" /> : <FileText size={14} />} {busyWord ? 'Membuat Word…' : 'Unduh Word (.docx)'}
    </button>
  );
  const infoWord = msgWord && <p className={`text-xs ${msgWord.startsWith('Gagal') ? 'text-red-600' : 'text-slate-500'}`}>{msgWord}</p>;

  if (!file) {
    return (
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="btn-light" onClick={siapkan} disabled={busy}>
            {busy ? <Loader2 size={14} className="animate-spin" /> : <FileText size={14} />} {busy ? 'Membuat PDF…' : label}
          </button>
          {tombolWord}
          {msg && <span className="text-sm text-red-600">{msg}</span>}
        </div>
        {infoWord}
      </div>
    );
  }
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn" onClick={bagikan}><Share2 size={14} /> Bagikan PDF{bisaBagikanFile(file.blob, file.nama) ? ' (WhatsApp, dll.)' : ''}</button>
        <button type="button" className="btn-light" onClick={() => unduhBlob(file.blob, file.nama)}><Download size={14} /> Unduh</button>
        {tombolWord}
        <button type="button" className="btn-light" onClick={siapkan} disabled={busy}>{busy ? <Loader2 size={14} className="animate-spin" /> : null} Buat ulang</button>
      </div>
      <p className="text-xs text-slate-500">{file.nama} · {Math.max(1, Math.round(file.blob.size / 1024))} KB {msg && `· ${msg}`}</p>
      {infoWord}
    </div>
  );
}
