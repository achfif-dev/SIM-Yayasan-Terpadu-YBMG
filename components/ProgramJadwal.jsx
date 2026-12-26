'use client';

import { useEffect, useRef, useState } from 'react';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { getDb } from '../lib/firebase';
import { CACHE_TTL, cached, useInView } from '../lib/hemat';
import { opsiLembaga } from '../lib/lembaga';
import { berikutnya, polaTeks, toStr } from '../lib/rutin';
import { MASJID_UTAMA, jumatMendatang, kelompokProgram, susunRawatib, tanggalPanjang, tertaut, SIKLUS } from '../lib/jadwal';

const baca = async (q) => (await getDocs(q)).docs.map((d) => {
  const { createdAt, updatedAt, ...isi } = d.data();
  return { id: d.id, ...isi };
});

function useData(key, fetcher) {
  const ref = useRef(null);
  const near = useInView(ref);
  const [data, setData] = useState(null);
  const [galat, setGalat] = useState(false);
  useEffect(() => {
    if (!near) return;
    cached(key, CACHE_TTL, fetcher).then(setData).catch((e) => { console.error(e); setGalat(true); });
  }, [near]); // eslint-disable-line react-hooks/exhaustive-deps
  const status = galat ? 'Data gagal dimuat. Muat ulang halaman untuk mencoba lagi.' : !data ? 'Memuat…' : '';
  return { ref, data, status };
}

export function ProgramPublik({ institutions }) {
  const { ref, data, status } = useData('program-v2', async () => {
    const db = getDb();
    const [programs, events, rutin] = await Promise.all([
      baca(collection(db, 'programs')),
      baca(query(collection(db, 'events'), where('tanggal', '>=', toStr(new Date())))),
      baca(collection(db, 'routine_events')),
    ]);
    return { programs, events, rutin };
  });
  const [siklus, setSiklus] = useState('Semua');
  const pilihan = SIKLUS.filter((s) => data?.programs.some((p) => p.siklus === s && p.tampil !== 'Tidak'));
  const grup = data ? kelompokProgram(data.programs.filter((p) => siklus === 'Semua' || p.siklus === siklus), opsiLembaga(institutions)) : [];
  const hariIni = toStr(new Date());
  const agenda = (id) => [
    ...tertaut(id, data.rutin).filter((r) => r.aktif !== 'Tidak' && berikutnya(r, hariIni))
      .map((r) => ({ id: r.id, judul: r.judul, ket: `${polaTeks(r)}, berikutnya ${tanggalPanjang(berikutnya(r, hariIni))}` })),
    ...tertaut(id, data.events).filter((e) => e.tanggal >= hariIni).sort((a, b) => a.tanggal.localeCompare(b.tanggal))
      .map((e) => ({ id: e.id, judul: e.judul, ket: tanggalPanjang(e.tanggal) })),
  ];
  return (
    <section id="program" ref={ref} className="mx-auto max-w-content px-4 py-16">
      <h2 className="text-center text-2xl font-bold">Program dan Kegiatan</h2>
      {pilihan.length > 0 && (
        <div className="mt-6 flex flex-wrap justify-center gap-2" role="group" aria-label="Siklus program">
          {['Semua', ...pilihan].map((s) => (
            <button key={s} type="button" aria-pressed={siklus === s} onClick={() => setSiklus(s)}
              className={`rounded-full px-4 py-1.5 text-sm font-medium ${siklus === s ? 'bg-brand-700 text-white' : 'bg-slate-100 hover:bg-slate-200'}`}>{s}</button>
          ))}
        </div>
      )}
      {(status || !grup.length) && <p className="mt-8 text-center text-slate-500">{status || 'Belum ada program.'}</p>}
      {grup.map((g) => (
        <div key={g.nama} className={`mt-8 ${g.anak ? 'border-l-2 border-brand-100 pl-4' : ''}`}>
          <h3 className="font-bold text-brand-800">{g.nama}</h3>
          <ul className="mt-2 divide-y rounded-card border bg-white">
            {g.items.map((p) => (
              <li key={p.id} className="p-4">
                <p className="font-semibold">{p.judul} <span className="ml-1 rounded-full bg-brand-100 px-2 py-0.5 text-xs text-brand-800">{p.status}</span></p>
                <p className="text-xs text-slate-500">{[p.jenis, p.siklus, p.jadwal, p.periode, p.sasaran && `Sasaran: ${p.sasaran}`, p.penanggungJawab && `PJ: ${p.penanggungJawab}`].filter(Boolean).join(' | ')}</p>
                {p.deskripsi && <p className="mt-1 whitespace-pre-line text-sm text-slate-600">{p.deskripsi}</p>}
                {agenda(p.id).length > 0 && (
                  <ul className="mt-2 space-y-1 border-l-2 border-brand-100 pl-3 text-sm">
                    {agenda(p.id).map((a) => <li key={a.id}><b>{a.judul}</b> <span className="text-slate-500">{a.ket}</span></li>)}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}

export function JadwalShalat() {
  const { ref, data, status } = useData('jadwal-v1', async () => {
    const db = getDb();
    const [jumat, rawatib] = await Promise.all([
      baca(query(collection(db, 'jadwal_jumat'), where('tanggal', '>=', toStr(new Date())))),
      baca(collection(db, 'jadwal_rawatib')),
    ]);
    return { jumat, rawatib };
  });
  const jumat = data ? jumatMendatang(data.jumat, toStr(new Date())) : [];
  return (
    <section id="jadwal" ref={ref} className="bg-white px-4 py-16">
      <div className="mx-auto max-w-content">
        <h2 className="text-center text-2xl font-bold">Petugas Shalat Jumat</h2>
        {(status || !jumat.length) && <p className="mt-8 text-center text-slate-500">{status || 'Jadwal Jumat belum diisi.'}</p>}
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {jumat.map((j) => (
            <article key={j.id} className="rounded-card border bg-slate-50 p-5">
              <h3 className="font-bold text-brand-800">Jumat, {tanggalPanjang(j.tanggal)}</h3>
              <p className="text-xs text-slate-500">{j.lembaga || MASJID_UTAMA}</p>
              <dl className="mt-3 grid grid-cols-[5rem_1fr] gap-y-1 text-sm">
                {[['Khatib', j.khatib], ['Imam', j.imam], ['Muadzin', j.muadzin]].map(([l, v]) => (
                  <div key={l} className="contents"><dt className="text-slate-500">{l}</dt><dd className="font-semibold">{v || '-'}</dd></div>
                ))}
              </dl>
              {j.tema && <p className="mt-2 text-sm">Tema: {j.tema}</p>}
              {j.catatan && <p className="mt-1 text-sm text-slate-600">{j.catatan}</p>}
            </article>
          ))}
        </div>

        <h2 className="mt-16 text-center text-2xl font-bold">Imam Rawatib</h2>
        {(status || !data?.rawatib.length) && <p className="mt-8 text-center text-slate-500">{status || 'Jadwal imam rawatib belum diisi.'}</p>}
        {susunRawatib(data?.rawatib).map((m) => (
          <div key={m.masjid} className="mt-8">
            <h3 className="mb-2 font-bold text-brand-800">{m.masjid}</h3>
            <div className="overflow-x-auto rounded-card border">
              <table className="w-full min-w-[40rem] text-left text-sm">
                <thead className="bg-brand-50">
                  <tr><th className="sticky left-0 bg-brand-50 p-3">Waktu</th>{m.baris[0].sel.map((s) => <th key={s.hari} className="p-3">{s.hari}</th>)}</tr>
                </thead>
                <tbody className="divide-y">
                  {m.baris.map((b) => (
                    <tr key={b.waktu}>
                      <th className="sticky left-0 bg-white p-3">{b.waktu}</th>
                      {b.sel.map((s) => (
                        <td key={s.hari} className="p-3 align-top">{s.imam || '-'}{s.badal && <span className="block text-xs text-slate-500">Badal: {s.badal}</span>}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
