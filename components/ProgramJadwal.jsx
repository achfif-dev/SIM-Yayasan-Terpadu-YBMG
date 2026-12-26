'use client';

import { useEffect, useRef, useState } from 'react';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { getDb } from '../lib/firebase';
import { CACHE_TTL, cached, useInView } from '../lib/hemat';
import { opsiLembaga } from '../lib/lembaga';
import { toStr } from '../lib/rutin';
import { MASJID_UTAMA, jumatMendatang, kelompokProgram, susunRawatib, tanggalPanjang } from '../lib/jadwal';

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
  const { ref, data, status } = useData('program-v1', () => baca(collection(getDb(), 'programs')));
  const grup = data ? kelompokProgram(data, opsiLembaga(institutions)) : [];
  return (
    <section id="program" ref={ref} className="mx-auto max-w-content px-4 py-16">
      <h2 className="text-center text-2xl font-bold">Program dan Kegiatan</h2>
      {(status || !grup.length) && <p className="mt-8 text-center text-slate-500">{status || 'Belum ada program.'}</p>}
      {grup.map((g) => (
        <div key={g.nama} className={`mt-8 ${g.anak ? 'border-l-2 border-brand-100 pl-4' : ''}`}>
          <h3 className="font-bold text-brand-800">{g.nama}</h3>
          <ul className="mt-2 divide-y rounded-card border bg-white">
            {g.items.map((p) => (
              <li key={p.id} className="p-4">
                <p className="font-semibold">{p.judul} <span className="ml-1 rounded-full bg-brand-100 px-2 py-0.5 text-xs text-brand-800">{p.status}</span></p>
                <p className="text-xs text-slate-500">{[p.jenis, p.jadwal, p.periode, p.sasaran && `Sasaran: ${p.sasaran}`, p.penanggungJawab && `PJ: ${p.penanggungJawab}`].filter(Boolean).join(' | ')}</p>
                {p.deskripsi && <p className="mt-1 whitespace-pre-line text-sm text-slate-600">{p.deskripsi}</p>}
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
