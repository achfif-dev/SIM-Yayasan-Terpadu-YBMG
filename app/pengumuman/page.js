import PengumumanPublik from '../../components/PengumumanPublik';
import { idAman, ringkas } from '../../lib/pengumuman';

// Satu pengumuman yang dibagikan lewat tautan: /pengumuman?id=<ID pengumuman>
// Judul, ringkasan, dan gambar pratinjau (WhatsApp/Facebook/Telegram) dibuat di server dari dokumen publik `announcements`;
// halamannya sendiri dimuat di browser (sama seperti /laporan).
const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
async function ambil(path) {
  if (!projectId) return null;
  try {
    const r = await fetch(`https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/${path}`, { next: { revalidate: 300 } });
    return r.ok ? ((await r.json()).fields || {}) : null;
  } catch (e) { return null; }
}
const str = (f, k) => (f && f[k] && typeof f[k].stringValue === 'string' ? f[k].stringValue.trim() : '');
const gambar = (url, kotak) => {
  if (!/^https:\/\//i.test(url || '')) return '';
  if (url.includes('res.cloudinary.com') && url.includes('/upload/') && !/\/upload\/[^/]*(c_|w_\d+)/.test(url)) {
    return url.replace('/upload/', `/upload/${kotak ? 'c_pad,w_800,h_800,b_white' : 'c_fill,w_1200,h_630'},f_jpg,q_auto/`);
  }
  return url;
};

export async function generateMetadata({ searchParams }) {
  const dasar = { title: 'Pengumuman' };
  const sp = (await searchParams) || {}; // Next 16: searchParams adalah Promise
  const id = idAman(sp.id);
  if (!id) return { ...dasar, robots: { index: false, follow: false } };
  const [a, pr] = await Promise.all([ambil(`announcements/${id}`), ambil('settings/profile')]);
  if (!a) return { ...dasar, robots: { index: false, follow: false } };
  const judul = str(a, 'judul') || 'Pengumuman';
  const yayasan = str(pr, 'namaYayasan');
  const description = ringkas(str(a, 'isi'), 200) || (yayasan ? `Pengumuman ${yayasan}` : 'Pengumuman');
  // Foto pengumuman dipakai bila ada (banner 1200x630); kalau tidak, logo yayasan; kalau tidak ada juga, Next memakai app/opengraph-image.png
  const foto = gambar(str(a, 'gambarUrl'), false);
  const logo = gambar(str(pr, 'logoUrl'), true);
  const img = foto || logo;
  const meta = {
    title: judul,
    description,
    openGraph: { title: judul, description, type: 'article', locale: 'id_ID', ...(yayasan ? { siteName: yayasan } : {}) },
    twitter: { card: foto ? 'summary_large_image' : 'summary', title: judul, description },
  };
  if (img) {
    meta.openGraph.images = [foto ? { url: img, width: 1200, height: 630, alt: judul } : { url: img, width: 800, height: 800, alt: judul }];
    meta.twitter.images = [img];
  }
  return meta;
}

export default function Page() {
  return <PengumumanPublik />;
}
