'use client';

import { useEffect, useState } from 'react';
import { Check, Copy, Facebook, Link as LinkIcon, MessageCircle, Send, Share2, X } from 'lucide-react';
import { bagikanGambar, bisaLembarBagikan, salinTeks } from '../lib/bagikan';
import { muatProfil } from '../lib/profil';
import { fbPengumumanUrl, ringkas, teksPengumuman, telegramPengumumanUrl, urlPengumuman, waPengumumanUrl } from '../lib/pengumuman';

// Tombol "Bagikan" untuk satu pengumuman → lembar tindakan: lembar bagikan HP, WhatsApp, Facebook, Telegram,
// salin tautan, dan salin teks. Tautannya halaman publik /pengumuman?id=<ID> yang punya pratinjau (judul + logo) di WhatsApp/Facebook.
// Props: pengumuman { id, judul, isi, tanggal, lembaga, sematkan }, opsi { namaYayasan, statusHukum }, kecil (tautan teks kecil), kelas (kelas tambahan).
export default function BagikanPengumuman({ pengumuman, opsi = {}, kecil = false, kelas = '' }) {
  const [buka, setBuka] = useState(false);
  const [bisaShare, setBisaShare] = useState(false);
  const [pesan, setPesan] = useState('');
  const [profil, setProfil] = useState(null);

  useEffect(() => { setBisaShare(bisaLembarBagikan()); }, []);
  // Tanpa opsi dari pemanggil (mis. di Admin), nama yayasan dibaca sekali saat lembar dibuka
  useEffect(() => {
    if (!buka || opsi.namaYayasan || profil) return;
    muatProfil().then(setProfil).catch(() => {});
  }, [buka, opsi.namaYayasan, profil]);
  useEffect(() => {
    if (!buka) return undefined;
    const h = (e) => { if (e.key === 'Escape') { e.stopPropagation(); setBuka(false); } };
    window.addEventListener('keydown', h, true);
    return () => window.removeEventListener('keydown', h, true);
  }, [buka]);

  if (!pengumuman?.id) return null;
  const link = urlPengumuman(pengumuman.id, typeof window === 'undefined' ? '' : window.location.origin);
  const info = opsi.namaYayasan ? opsi : { namaYayasan: profil?.namaYayasan === 'Yayasan' ? '' : profil?.namaYayasan, statusHukum: profil?.statusHukum };
  const teks = teksPengumuman(pengumuman, { ...info, link });
  const tutup = () => { setBuka(false); setPesan(''); };
  const buka_ = (url) => window.open(url, '_blank', 'noopener,noreferrer');
  const salin = async (isi, ok) => setPesan((await salinTeks(isi)) ? ok : 'Gagal menyalin. Salin manual dari kolom di atas.');

  const lembar = async () => {
    try {
      // Pengumuman berfoto: kirim fotonya sekalian (teks + tautan di keterangan); bila tak didukung, bagikan tautan saja
      if (pengumuman.gambarUrl) {
        const r = await bagikanGambar({ gambarUrl: pengumuman.gambarUrl, nama: pengumuman.judul, teks });
        if (r !== 'gagal') return;
      }
      await navigator.share({ title: pengumuman.judul, text: ringkas(pengumuman.isi, 140), url: link });
    } catch (e) {
      if (!e || e.name !== 'AbortError') setPesan('Gagal membuka lembar bagikan. Pakai tombol lain.');
    }
  };

  const item = 'flex w-full items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-left text-sm font-medium text-slate-700 hover:bg-slate-50';
  const pemicu = kecil
    ? `inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:underline ${kelas}`
    : `btn-light !px-3 !py-1.5 !text-xs ${kelas}`;

  return (
    <>
      <button type="button" className={pemicu} onClick={(e) => { e.stopPropagation(); setBuka(true); }}>
        <Share2 size={kecil ? 14 : 15} /> Bagikan
      </button>
      {buka && (
        <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/50 p-3 sm:items-center" onClick={(e) => { e.stopPropagation(); tutup(); }} role="dialog" aria-modal="true" aria-label="Bagikan pengumuman">
          <div className="max-h-[90vh] w-full max-w-sm space-y-2 overflow-y-auto rounded-2xl bg-slate-50 p-4 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between gap-2">
              <p className="font-bold text-slate-800">Bagikan pengumuman</p>
              <button type="button" className="rounded-full p-1.5 hover:bg-slate-200" onClick={tutup} aria-label="Tutup"><X size={18} /></button>
            </div>
            <p className="line-clamp-2 rounded-xl bg-white p-3 text-sm font-semibold text-slate-700">{pengumuman.judul}</p>
            <input readOnly value={link} aria-label="Tautan pengumuman" className="inp w-full text-xs" onFocus={(e) => e.target.select()} />
            {bisaShare && <button type="button" className={item} onClick={lembar}><Share2 size={18} /> {pengumuman.gambarUrl ? 'Bagikan + foto ke aplikasi…' : 'Bagikan ke aplikasi…'}</button>}
            <button type="button" className={item} onClick={() => buka_(waPengumumanUrl(teks))}><MessageCircle size={18} /> WhatsApp</button>
            <button type="button" className={item} onClick={() => buka_(fbPengumumanUrl(link))}><Facebook size={18} /> Facebook</button>
            <button type="button" className={item} onClick={() => buka_(telegramPengumumanUrl(link, pengumuman.judul))}><Send size={18} /> Telegram</button>
            <button type="button" className={item} onClick={() => salin(link, 'Tautan disalin.')}><LinkIcon size={18} /> Salin tautan</button>
            <button type="button" className={item} onClick={() => salin(teks, 'Teks pengumuman disalin.')}><Copy size={18} /> Salin teks lengkap</button>
            {pesan && <p className="flex items-center gap-1.5 text-xs text-slate-600" role="status"><Check size={13} className="shrink-0 text-emerald-600" /> {pesan}</p>}
          </div>
        </div>
      )}
    </>
  );
}
