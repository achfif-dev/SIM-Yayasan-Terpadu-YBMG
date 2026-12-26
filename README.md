# SIM Yayasan Terpadu (Next.js 16 + Firebase Spark Plan)

1. Buat project Firebase: aktifkan Firestore dan Authentication (Email/Password). Storage TIDAK diperlukan.
2. Tambahkan user admin di Firebase Console → Authentication → Users. **Email admin harus terverifikasi** (rules menolak tulis bila belum): login Google otomatis terverifikasi; untuk Email/Password, saat login pertama aplikasi mengirim tautan verifikasi — klik tautannya lalu masuk lagi.
3. Salin `.env.example` menjadi `.env.local`, isi nilainya dari Project Settings → Web App.
4. Tempel isi `firestore.rules` ke Firestore → Rules, lalu Publish.
5. `npm install && npm run dev`
6. Deploy: push ke GitHub → Import di Vercel → isi Environment Variables yang sama → Deploy.
7. Di Firebase → Authentication → Settings → Authorized domains, tambahkan domain Vercel Anda.

Gambar (logo/foto) otomatis dikompres ke maks. 320px dan disimpan di Firestore.

## Fitur laporan kas
- **Beranda → Transparansi Keuangan → Laporan Kas**: filter unit/tahun/bulan, ringkasan saldo awal–akhir, grafik per bulan (atau per tahun) dan per unit, tabel rincian, serta tombol ekspor **Excel (.xls)** dan **PDF** (membuka dialog cetak → pilih "Simpan sebagai PDF").
- **Admin → Kas**: laporan yang sama tampil di bawah daftar transaksi dan ikut ter-update setelah tambah/edit/hapus.
- **Bukti transaksi**: unggah foto nota/kwitansi di form transaksi (maks. ±1000 px). Tanpa Cloudinary, gambar disimpan di koleksi Firestore `receipts` (bukan di dokumen transaksi) dan dimuat hanya saat tombol "Lihat" diklik. Bukti ditampilkan publik, jadi jangan unggah nota yang memuat data pribadi.

## Ringkasan kas & hemat kuota baca
- Beranda membaca **1 dokumen** `settings/ringkasanKas` (total masuk/keluar per unit dan per bulan) untuk kartu saldo. Rincian transaksi baru dimuat saat pengunjung menekan **Tampilkan laporan rinci**.
- Ringkasan diperbarui otomatis setiap transaksi disimpan/dihapus di **Admin → Kas**. Setelah memasang pembaruan ini, klik **Bangun ulang ringkasan** sekali. Sebelum ringkasan ada, beranda tetap berfungsi (membaca semua transaksi seperti dulu).
- Jika data keuangan gagal dimuat, beranda menampilkan pesan galat (bukan Rp 0).

## Aturan Firestore
- `firestore.rules` kini per koleksi: baca publik untuk koleksi beranda, tulis hanya admin terverifikasi; koleksi tak dikenal ditolak. Transaksi harus bertipe masuk/keluar dengan jumlah > 0. Bukti nota (`receipts`) hanya bisa dibuka per-ID (`get`), tidak bisa didaftar publik.
- Tempel ulang isi `firestore.rules` ke Firestore → Rules, lalu Publish.
- Disarankan juga mengaktifkan **App Check** (reCAPTCHA) di Firebase Console untuk menekan penyalahgunaan kuota.

## Riwayat perubahan kas (audit)
- Setiap transaksi yang ditambah/diubah/dihapus dicatat di koleksi `audit_log` (siapa, kapan, nilai sebelum & sesudah). Log hanya bisa dibaca admin dan **tidak bisa diubah atau dihapus** (lihat `firestore.rules`). Lihat di **Admin → Kas → Lihat riwayat perubahan kas**.
- Dokumen yang disimpan lewat admin kini juga membawa `createdBy`, `updatedAt`, `updatedBy`.
- Bukti nota yang diunggah tetapi tidak jadi disimpan (diganti, dibatalkan, atau pindah tab) otomatis dihapus dari `receipts`.

## Berita, galeri & urutan lembaga
- Berita dan galeri memuat data terbaru dulu (12 item). Bila filter lembaga tidak menemukan apa pun di data itu, tombol **Muat ... lebih lama** mengambil halaman berikutnya (tanpa indeks tambahan).
- Lembaga kini punya **Nomor Urut Tampil** (kosong = 0, lalu urut nama).
- Cache browser melewati data > ±2 juta karakter agar tidak gagal diam-diam; aktifkan Cloudinary bila galeri besar.

## Mengamankan preset Cloudinary (unsigned)
Nama cloud dan preset berada di `NEXT_PUBLIC_*`, jadi siapa pun bisa mengunggah memakai preset itu. Di Cloudinary → Settings → Upload → preset, batasi: folder tetap, format yang diizinkan (jpg/png/webp), ukuran file maksimum, dan aktifkan moderasi/quota. Jangan memakai preset itu untuk hal lain.

## Berita & kegiatan
- **Admin → Berita / Kegiatan / Galeri**: kelola pengumuman (koleksi `announcements`), jadwal kegiatan (`events`), dan foto galeri (`gallery`). Setiap item bisa dikaitkan ke satu lembaga (dipilih dari daftar Lembaga) atau dikosongkan untuk "Umum".
- **Beranda**: bagian *Berita & Kegiatan* (pengumuman, dengan opsi sematkan "Penting", plus jadwal kegiatan mendatang dan arsip yang sudah lewat) dan *Galeri Kegiatan* (grid foto dengan lightbox). Satu filter lembaga berlaku untuk keduanya.
- Beranda hanya memuat 12 pengumuman terbaru, kegiatan mulai 30 hari terakhir, dan 24 foto terbaru. Tanpa Cloudinary foto disimpan di Firestore (±800–900 px); untuk galeri yang besar sebaiknya aktifkan Cloudinary.
- Kegiatan (Admin → Kegiatan) kini punya kolom **Foto / banner kegiatan** (opsional, jalur unggah sama dengan berita: Cloudinary bila aktif, kalau tidak Firestore). Tampil di kartu Jadwal Kegiatan dan di panel kalender. Rules tidak perlu diubah.

## Kegiatan rutin (berulang)
- **Admin → Rutin**: catat kegiatan yang berulang **sekali saja** sebagai aturan (koleksi `routine_events`), bukan satu dokumen per tanggal. Pilihan pengulangan: setiap hari, setiap pekan (boleh beberapa hari, mis. Senin & Kamis), dua pekan sekali, bulanan menurut tanggal (mis. tanggal 1; tanggal 31 = akhir bulan), bulanan menurut pekan & hari (mis. Jumat pekan ke-1 / pekan terakhir), dan tahunan (tanggal + bulan, mis. 17 Agustus).
- **Kalender Hijriah**: *Setiap bulan Hijriah* (satu atau beberapa tanggal, mis. `13,14,15` untuk puasa Ayyamul Bidh) dan *Setiap tahun Hijriah* (mis. 10 Muharram). Tanggal 30 dipakai sebagai hari terakhir bila bulannya hanya 29 hari. Perhitungan memakai kalender Umm al-Qura bawaan browser; karena penetapan Kemenag RI bisa berbeda sehari, ada pilihan **Koreksi kalender Hijriah** (sehari lebih lambat/cepat) per kegiatan. Tanggal Hijriah ikut tampil di kartu beranda.
- **Pengecualian**: kolom *Tanggal ditiadakan* menerima tanggal tunggal dan rentang, dipisah koma/baris (`2026-12-25, 2026-12-28..2027-01-02`), dan sakelar **Ditiadakan selama bulan Ramadan**. Tanggal itu dilewati, dan beranda memberi catatan "Ditiadakan pada …" bila jadwal terdekat sedang libur.
- Opsi: tanggal mulai/berakhir, jam, lokasi, lembaga, dan sakelar **Tampilkan di beranda** (nonaktifkan tanpa menghapus).
- **Beranda → Berita & Kegiatan**: di bawah *Jadwal Kegiatan* muncul blok **Kegiatan Rutin** (dikelompokkan Harian/Pekanan/Bulanan/Tahunan) lengkap dengan pola ("Setiap Jumat pekan ke-1") dan tanggal berikutnya yang dihitung otomatis. Filter lembaga berlaku juga untuk blok ini.
- Logika perhitungan ada di `lib/rutin.js` (fungsi murni, tanpa Firebase).
- **Wajib**: tempel ulang `firestore.rules` ke Firestore → Rules → Publish (ada aturan baru untuk `routine_events`); tanpa ini simpan/baca kegiatan rutin akan ditolak.

## Bidang yayasan: keagamaan, sosial, kemanusiaan (sesuai AD/ART)
- Kategori lembaga sekaligus unit kas kini adalah **Keagamaan**, **Sosial**, dan **Kemanusiaan** (sebelumnya Masjid / Pendidikan / Sosial). Daftar ada di `lib/bidang.js`; dipakai di Admin (Lembaga, Kas), beranda (filter, kartu keuangan), dan laporan kas.
- **Data lama tidak perlu dimigrasi.** Nama lama dipetakan saat dibaca: **Masjid → Keagamaan**, **Pendidikan → Sosial**, Sosial tetap Sosial (peta `PETA_LAMA` di `lib/bidang.js`). Nilai barunya tertulis sendiri saat lembaga/transaksi itu diedit dan disimpan, dan dokumen ringkasan kas lama tetap terbaca (dijumlahkan per bidang baru) sampai Anda menekan **Admin → Kas → Bangun ulang ringkasan**.
- Pendidikan dipetakan ke Sosial karena pendidikan lazimnya masuk bidang sosial. Jika AD/ART menempatkannya di bidang lain (mis. pesantren di Keagamaan), ubah satu baris `PETA_LAMA`; atau ubah bidang tiap lembaga lewat Admin → Lembaga (transaksi kas lama mengikuti `PETA_LAMA`).
- **Kemanusiaan** baru dan belum punya data: buat lembaganya di Admin → Lembaga, lalu catat kasnya dengan Bidang (Kas) = Kemanusiaan.

## Sub unit di bawah lembaga (termasuk Usaha)
- **Admin → Lembaga**: isi kolom **Sub unit dari** untuk menjadikan sebuah entri sub unit dari lembaga utama (berbidang Keagamaan / Sosial / Kemanusiaan). Kosongkan untuk lembaga utama. Satu tingkat saja (sub unit tidak punya sub unit). Sub unit **mewarisi kategori/kas induknya**.
- **Jenis sub unit**: *Unit* (kelas, program, TK/SD, layanan, dll.) atau *Usaha*. Karena yayasan bergerak di bidang keagamaan, sosial, dan kemanusiaan (bukan usaha), **Usaha hanya boleh di bawah lembaga bidang Keagamaan, mis. Masjid** (aturan ada di `USAHA_DI` pada `lib/lembaga.js`; ubah di sana bila kebijakan berubah). Lembaga bidang Sosial/Kemanusiaan tidak bisa punya unit Usaha, dan lembaga Keagamaan yang masih punya unit Usaha tidak bisa dipindah ke bidang lain.
- Nama harus **unik** (dipakai sebagai penanda di berita, kegiatan, dan kas). Lembaga yang masih punya sub unit tidak bisa dihapus sebelum sub unitnya dihapus/dipindah. Data lama otomatis menjadi lembaga utama (tidak perlu migrasi).
- **Beranda**: sub unit tampil di dalam kartu lembaga induknya ("Unit di bawahnya", unit Usaha berlencana kuning). Filter lembaga pada Berita & Kegiatan menampilkan sub unit menjorok di bawah induknya; memilih lembaga utama juga menampilkan konten sub unitnya.
- **Kas**: kolom transaksi *Lembaga / Sub Unit* kini berupa pilihan (teks bebas lama tetap terbaca). Sistem menolak penanda yang tidak sejalan, mis. transaksi untuk "Kantin Masjid" harus berada di Kas Keagamaan. Total per bidang (Keagamaan/Sosial/Kemanusiaan) di beranda tidak berubah; di Admin → Kas laporan memuat tabel **Per lembaga & sub unit** (masuk, keluar, selisih = laba/rugi kas untuk Usaha) dan ikut diekspor ke Excel/PDF. Tabel ini sengaja hanya tampil di admin; untuk menampilkannya di beranda, teruskan `lembaga={institutions}` ke `<LaporanKas>` di `app/page.js`.

## Kalender bulanan di beranda
- Di **Berita & Kegiatan** muncul **Kalender Kegiatan** (grid bulan, pekan mulai Minggu) yang menggabungkan kegiatan sekali jalan (titik/label biru) dan kegiatan rutin (kuning) dalam satu tampilan. Ketuk tanggal untuk melihat rincian di panel samping/bawah, lengkap dengan tanggal Hijriah dan tombol Google Kalender/.ics/WhatsApp.
- Hari yang **ditiadakan** (pengecualian/libur Ramadan) tetap tercantum di rincian dengan coretan dan lencana "Ditiadakan", tetapi tidak dihitung di grid.
- **Kalender Hijriah**: tiap sel Masehi memuat angka kecil tanggal Hijriah (awal bulan diberi nama, mis. "1 Rajab"), judul bulan menampilkan rentang Hijriahnya ("Jumadil Awal – Jumadil Akhir 1448 H"), dan panel rincian menampilkan kedua tanggal. Sakelar **Masehi | Hijriah** mengganti grid menjadi **per bulan Hijriah** (29/30 hari, angka besar = tanggal Hijriah, angka kecil = tanggal Masehi) dengan navigasi bulan Hijriah sendiri; kegiatan rutin Hijriah (Ayyamul Bidh, 10 Muharram, dll.) tampil di tanggal yang tepat.
- **Koreksi Hijriah** (pilihan di atas kalender): Umm al-Qura (bawaan), sehari lebih lambat (penetapan Kemenag RI sering demikian), atau sehari lebih cepat. Pilihan diingat di browser pengunjung. Ini hanya memengaruhi tampilan kalender; kegiatan rutin Hijriah memakai koreksi yang diatur pada kegiatannya masing-masing (Admin → Rutin). Tanggal dihitung dari tabel kalender, bukan hasil rukyat/sidang isbat.
- HP menampilkan titik penanda per tanggal; layar lebar menampilkan judul singkat (maks. 2 + "+n lagi"). Navigasi bulan: mundur hingga bulan data sekali jalan yang dimuat (30 hari terakhir), maju hingga 12 bulan; kegiatan rutin dihitung untuk bulan mana pun. Filter lembaga berlaku. Logika di `lib/bulan.js`, tampilan di `components/KalenderBulanan.jsx`.

## Kalender & WhatsApp
- Tiap kegiatan (sekali jalan maupun rutin) di beranda punya tombol **Google Kalender**, **.ics** (Apple/Outlook/kalender HP) dan **WhatsApp**. Kegiatan rutin sederhana (harian, pekanan, 2 pekan, bulanan, tahunan Masehi) masuk kalender sebagai **acara berulang** (RRULE); yang tidak bisa dinyatakan RRULE (Hijriah, ada pengecualian/libur Ramadan, tanggal 29–30, 29 Februari) diurai menjadi tanggal-tanggal nyata untuk 12 bulan ke depan.
- **Bagikan jadwal 7 hari ke WhatsApp** (di atas daftar Jadwal Kegiatan) membuat teks rapi berisi kegiatan sekali jalan + kemunculan kegiatan rutin pekan ini; **Semua ke kalender (.ics)** mengunduh seluruh kegiatan rutin sekaligus.
- Zona waktu tetap WIB (Asia/Jakarta). Logika ada di `lib/kalender.js`.

## Daftar admin dikelola dari panel
- **Pemilik** = email di `NEXT_PUBLIC_ADMIN_EMAILS` dan di fungsi `isOwner()` pada `firestore.rules` (hanya dua tempat ini, diisi sekali). Pemilik selalu bisa masuk, jadi tidak bisa terkunci.
- **Admin tambahan**: Admin → tab **Admin** (hanya tampil untuk pemilik) → masukkan email. Disimpan di koleksi `admins` (ID = email huruf kecil). Tanpa ubah `.env`/rules/deploy. Admin tambahan punya akses seperti pemilik, kecuali kelola admin. Syarat: punya akun Firebase Authentication dan emailnya terverifikasi.
- **Wajib tempel ulang `firestore.rules`** (ada fungsi `isOwner()`, `isAdmin()` baru, dan aturan koleksi `admins`).

## Cadangan & pemulihan (Admin → Cadangan)
- **Unduh cadangan (.json)** untuk koleksi yang dipilih (pengaturan, lembaga, pengurus, berita, kegiatan, rutin, galeri, kas, bukti nota, riwayat kas; daftar admin khusus pemilik). Tanggal Firestore disimpan sebagai ISO dan dipulihkan lagi sebagai Timestamp. Muncul peringatan bila belum pernah/lebih dari 30 hari sejak cadangan terakhir dari perangkat itu.
- **Pulihkan**: pilih berkas → tampil ringkasan jumlah per koleksi → ketik `PULIHKAN`. Dokumen ber-ID sama ditimpa, dokumen lain tidak dihapus; `audit_log` dan `admins` tidak dipulihkan. Pemulihan dicatat di Riwayat Kas.
- Setiap dokumen yang dibaca = 1 pembacaan Firestore (gratis 50.000/hari). Logika di `lib/cadangan.js`.

## Konfigurasi tampilan (Admin → Tampilan)
- Warna utama, warna latar, font judul/isi (Google Fonts), ukuran teks, lebar konten, sudut kartu, dan bagian beranda yang ditampilkan.
- **Foto latar hero**: ganti latar hijau dengan foto; tepinya memudar (transparan) ke warna utama. Atur kejelasan foto, lebar pudar, lapisan warna, dan posisi fokus.
- **Media sosial**: Instagram, Facebook, YouTube, TikTok, X, Telegram, WhatsApp, website, plus tautan tambahan (`Nama|URL`). Tampil di footer dan (opsional) di hero.
- Disimpan di Firestore `settings/tampilan` (rules tidak perlu diubah).
- Menambah opsi baru: lihat komentar di atas `lib/tampilan.js` (default → skema field → pakai di `app/page.js`).

## Hemat kuota Firestore (Spark) & Cloudinary
- Isi `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME` dan `NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET` (unsigned preset) di Vercel → **Redeploy** (variabel `NEXT_PUBLIC_*` ikut dibangun saat build). Setelah itu semua foto baru (latar, galeri, berita, pengurus) masuk ke Cloudinary, bukan Firestore.
- Foto Cloudinary ditampilkan otomatis dalam ukuran/format ringan (`f_auto,q_auto,w_…`). Foto besar diperkecil dulu di HP sebelum diunggah.
- Data beranda di-cache 10 menit di browser pengunjung. Transaksi, berita, kegiatan, dan galeri baru dibaca saat bagiannya mendekati layar.
- Foto lama yang sudah tersimpan di Firestore tetap di sana sampai diunggah ulang. Foto latar juga bisa berupa URL atau file di folder `public/` (mis. `/latar.jpg`).

## Sumbangan umum yayasan → kas otomatis + ucapan terima kasih
- **Admin → Donatur**: bila sumbangan **tidak** dipilih untuk kegiatan (Umum), sumbangan otomatis dicatat sebagai pemasukan di koleksi `transactions` (ID `d_<idDonasi>`), lengkap dengan jejak di Riwayat Kas (`audit_log`) dan pembaruan inkremental `settings/ringkasanKas`. Tidak perlu lagi mengetik ulang di tab Kas, (rules perlu diperbarui: lihat bagian "Perbaikan hasil audit" di bawah).
- Admin memilih **Kas bidang** (Keagamaan/Sosial/Kemanusiaan; wajib) dan, bila perlu, lembaga/sub unit (daftar disaring menurut bidang; divalidasi oleh `validasiKas`). Pilihan bidang terakhir diingat di browser.
- **Privasi**: transaksi kas tampil publik, jadi keterangan otomatis ditulis `Infaq umum · Hamba Allah`. Nama donatur hanya ditulis bila kotak "Tampilkan nama donatur di laporan kas publik" dicentang. Nomor WhatsApp tidak pernah masuk ke kas.
- Menghapus donasi ikut mencabut pemasukannya dari kas (dan menurunkan ringkasan). Donasi umum lama tampil dengan tombol **Catat ke kas** (aman diulang: tidak menggandakan; tetap jangan dipakai bila sudah pernah diketik manual di tab Kas dengan ID lain).
- **Ucapan terima kasih** (WhatsApp/PDF) untuk sumbangan umum kini berbunyi "untuk mendukung program dan kegiatan <nama yayasan>" (`tujuanUcapan` di `lib/kegiatan.js`). Panel ucapan otomatis terbuka setelah simpan.
- Logika ada di `lib/donasiKas.js`. Bila ringkasan belum pernah dibangun, beranda tetap membaca semua transaksi (perilaku lama), jadi tidak ada ringkasan parsial.
- **Bukti transfer / lainnya**: form donasi punya kolom **Foto bukti transfer** (opsional), dan tiap donasi di riwayat bisa **menambah/mengganti** bukti (ikon unggah) atau **melihatnya** (ikon klip). Memakai jalur unggah yang sama dengan nota kas (`lib/upload.js`: Cloudinary bila aktif, kalau tidak koleksi `receipts`). Bukti baru disimpan di koleksi `bukti_donasi` (khusus admin) dan **sengaja tidak disalin** ke transaksi kas atau kas kegiatan karena bisa dibaca publik dan bukti transfer memuat nomor rekening/nama. Bukti ikut terhapus bersama donasinya; unggahan yang dibatalkan dibersihkan otomatis.

## Layar pembuka berlogo (tanpa tampilan bawaan saat refresh)
- Saat aplikasi dimuat/di-refresh, tampil layar pembuka berisi **logo & nama yayasan** (`components/Splash.jsx`). Logo dan nama dirender dari server di `app/layout.js` (dibaca dari `settings/profile`, di-cache 5 menit), jadi sudah ada di HTML pertama, juga pada kunjungan pertama saat cache browser masih kosong. Tanpa logo, dipakai ikon bangunan.
- Beranda membuka layar pembuka setelah profil, tema (Admin → Tampilan), dan foto hero selesai dimuat, sehingga hero/tombol/bagian bawaan tidak sempat terlihat lalu berganti. Halaman lain (admin, login, laporan) menutupnya segera.
- Pengaturan di bagian atas `components/Splash.jsx`: `MIN_MS` (tampil minimal, 700 ms), `MAX_MS` (batas aman 8 detik; bila data gagal dimuat halaman tetap terbuka), `FADE_MS`. Gaya di `app/globals.css` (`.splash*`), mengikuti warna tema; animasi dimatikan bagi pengguna yang memilih "kurangi gerakan".
- Perubahan logo di Admin → Identitas tampil di layar pembuka paling lama 5 menit kemudian (cache server).

## Status Hukum yayasan
- **Admin → Identitas → Status Hukum** (disimpan di `settings/profile.statusHukum`; isi mis. "Akta Notaris No. … / SK Kemenkumham AHU-…"). Kolom boleh kosong; bila kosong, baris statusnya tidak tampil di mana pun.
- Tampil tepat di **bawah nama yayasan** di: header, hero, dan footer beranda; layar pembuka; header laporan kegiatan publik (`/laporan`).
- Ikut tercetak di: **kop semua PDF** (susunan panitia, laporan pertanggungjawaban), **PDF ucapan terima kasih**, **Excel & cetak PDF laporan kas**, serta semua **teks WhatsApp** (ucapan terima kasih, susunan panitia, laporan keuangan kegiatan, jadwal kegiatan & jadwal 7 hari).
- Perubahan terlihat di beranda sampai ±10 menit (cache browser pengunjung) dan di layar pembuka sampai ±5 menit (cache server); PDF/teks yang dibuat dari panel admin langsung memakai nilai terbaru.

## Perbaikan hasil audit (November 2026)

**Wajib dilakukan setelah memasang pembaruan ini**
1. **Publikasikan ulang `firestore.rules`** (Firebase Console → Firestore → Rules). Ada tiga perubahan: `audit_log` kini mewajibkan `oleh` = email yang login dan `waktu` = waktu server; koleksi baru `bukti_donasi` (khusus admin); validasi field `dana` pada transaksi. Tanpa rules baru, pencatatan kas/donasi akan ditolak karena log audit tidak lolos.
2. `npm install` lalu **commit `package-lock.json`** agar build Vercel selalu memakai versi yang sama; jalankan `npm audit` dan `npm test`. Next 14 sudah tertinggal dua versi mayor: rencanakan upgrade.

**Yang berubah**
- **Donasi → kas atomik & idempoten** (`lib/donasiKas.js`): transaksi, jejak audit, ringkasan beranda, dan penanda `kasId` ditulis dalam satu `writeBatch`. Gagal = tidak ada yang tertulis, dan menekan "Catat ke kas" lagi tidak menggandakan ringkasan. Hapus donasi juga satu batch.
- **Jejak audit atomik** (`lib/audit.js`): perubahan Kas dan log ditulis bersama; kini juga mencatat hapus donasi, tambah/cabut admin, dan pemulihan cadangan (rincian per koleksi).
- **Jenis dana** (`dana`: Tidak terikat / Zakat / Wakaf / Infaq terikat): donasi berjenis Zakat/Wakaf otomatis ditandai; laporan kas (layar, Excel, PDF) menampilkan rincian saldo per jenis dana. Transaksi lama dianggap "Tidak terikat": tandai ulang yang perlu lewat Admin → Kas → Ubah. Ini alat pemisah pencatatan, bukan pengganti arahan akuntan/pengawas syariah tentang pengelolaan zakat dan wakaf.
- **Cadangan**: pemulihan hanya untuk pemilik, ringkasan kas dibangun ulang otomatis setelah pemulihan, ada peringatan bahwa berkas memuat nomor WA.
- **Privasi**: bukti transfer donasi baru disimpan di `bukti_donasi` (khusus admin); nama donatur di kas kegiatan kini *anonim secara bawaan*. Bukti lama di `receipts` dan berkas Cloudinary tetap berupa URL publik (tidak bisa dibuat privat dengan unsigned preset).
- **`lembagaId`** pada transaksi: riwayat tetap tersambung bila lembaga diganti namanya (transaksi lama tetap dicocokkan lewat nama).
- **PDF laporan kas** kini dibuat dengan jsPDF (`pdfKas` di `lib/pdfdoc.js`, tombol Bagikan/Unduh seperti LPJ), bukan lagi dialog cetak lewat popup yang sering diblokir di HP.
- Daftar donatur: pencarian + "Muat 100 lebih lama". Header keamanan di `next.config.mjs`. Bug kecil `tglPanjang`. Tes unit (`tests/pure.test.js`) dan `.eslintrc.json`.

**Keamanan tambahan: App Check (opsional, bertahap)**
Isi `NEXT_PUBLIC_RECAPTCHA_SITE_KEY` (reCAPTCHA v3) lalu pantau di Firebase Console → App Check. Jangan langsung "Enforce" untuk Firestore: `layout.js`, `manifest.js`, dan halaman laporan membaca Firestore lewat REST tanpa token dari server, jadi akan ditolak (aplikasi jatuh ke nilai bawaan, mis. logo splash hilang). Rencana lanjutan yang lebih tuntas: pindahkan pembacaan publik ke server (Admin SDK + `revalidate`) lalu tutup baca publik di rules.

**Belum dikerjakan**
Beranda masih client-side (belum SSR/ISR); pembatasan pemulihan cadangan hanya di UI (rules tidak bisa membedakan pemilik); CSP baru terpasang sebagai *Report-Only* (`next.config.mjs`): pantau Console browser beberapa hari, perbaiki sumber yang terlaporkan, lalu ganti nama header menjadi `Content-Security-Policy`; CSP ketat tanpa `unsafe-inline` butuh nonce untuk skrip tema.

## Notulen Rapat (terintegrasi dengan Kepanitiaan)
- **Admin → Notulen Rapat**: catat rapat (jenis, tanggal, tempat, pimpinan, notulis), daftar hadir (bisa diambil dari Pengurus), agenda, pembahasan, **keputusan**, tindak lanjut, dan rapat berikutnya. Bagikan lewat teks WhatsApp atau **PDF** (kop yayasan, tanda tangan & stempel dari menu Tanda Tangan & Stempel).
- **Keputusan kepanitiaan** berisi info kegiatan, susunan panitia, dan RAB. Setelah notulen berstatus **Final**, tombol **Terapkan ke Kepanitiaan** (1) membuat kegiatan baru di Admin → Kepanitiaan dengan ID tetap `n_<notulen>_<keputusan>` atau (2) menggabungkan perubahan susunan/RAB ke kegiatan yang sudah ada. Semuanya satu `writeBatch` atomik bersama jejak di `audit_log`.
- **Aman diulang**: tidak ada kegiatan ganda; nama yang sudah terisi tidak pernah dikosongkan; jabatan tunggal (Ketua, Bendahara, dst.) yang berganti orang ditampilkan sebagai konfirmasi sebelum diterapkan. Menghapus orang dari panitia tetap dilakukan di tab Panitia. Kegiatan hasil penerapan tidak publik sampai admin mengaktifkannya.
- **Privasi**: koleksi `notulen` hanya bisa dibaca admin. Hanya hasil keputusan yang disalin ke `panitia` (yang bisa dibagikan publik); pembahasan, daftar hadir, dan tindak lanjut tidak ikut.
- Tab **Rapat** pada tiap kegiatan menampilkan notulen terkait dan tombol lompat ke notulennya; dari notulen ada tombol lompat ke kepanitiaan.
- Notulen ikut **Cadangan & pemulihan**. Logika murni di `lib/notulen.js`, penerapan di `lib/notulenKegiatan.js`, tes di `tests/notulen.test.js`.
- **Wajib**: publikasikan ulang `firestore.rules` (aturan baru `notulen` dan validasi `panitia`).

### Perbaikan hasil audit (27 November 2026)
- `panitia` kini divalidasi di rules (nama wajib, `publik` boolean, susunan/RAB berupa daftar); sebelumnya semua tulisan admin diterima apa adanya.
- Hapus kegiatan kini bertahap per batch, dokumen kegiatan dan jejak audit ditulis atomik (sebelumnya hapus satu per satu tanpa jejak, bisa menyisakan data yatim).
- Menyimpan ulang Undangan tidak lagi merusak `createdAt` (Timestamp berubah menjadi objek biasa lewat `JSON.stringify`).

## Bagikan pengumuman (28 November 2026)
- Tiap pengumuman punya tautan publik **`/pengumuman?id=<ID>`** (halaman `app/pengumuman/page.js`, tampilan `components/PengumumanPublik.jsx`). Judul, ringkasan isi, dan gambar pratinjau (foto pengumuman, atau logo yayasan bila tak ada foto) dibuat di server sehingga tampil rapi saat tautan ditempel di WhatsApp/Facebook/Telegram.
- Tombol **Bagikan** (`components/BagikanPengumuman.jsx`) ada di kartu pengumuman beranda, jendela "Baca selengkapnya", halaman pengumuman, dan **Admin → Berita** (tiap baris). Pilihan: lembar bagikan HP, WhatsApp (teks siap kirim + tautan), Facebook, Telegram, salin tautan, salin teks lengkap.
- Logika murni di `lib/pengumuman.js`, tes di `tests/pengumuman.test.js`. Rules Firestore **tidak perlu diubah** (`announcements` sudah terbaca publik).
- Catatan: pengumuman yang dihapus akan menampilkan "Pengumuman tidak tersedia". Pratinjau tautan di-cache ±5 menit (server) dan lebih lama di sisi WhatsApp/Facebook.

## Lampiran PDF pada pengumuman
- **Admin → Berita → Lampiran PDF** (maks. 10 MB). Tampil di beranda (kartu & "Baca selengkapnya") dan halaman `/pengumuman`, dengan tombol **Lihat** dan **Unduh PDF** (`fl_attachment`). Link unduhnya ikut di teks WhatsApp saat pengumuman dibagikan.
- **Hanya lewat Cloudinary** (tidak disimpan di Firestore: batas dokumen ±1 MiB dan boros kuota baca). Vercel tidak ikut menanggung lalu lintas unduhan.
- Setelan wajib: (1) Cloudinary → Settings → Security → centang **Allow delivery of PDF and ZIP files**; (2) buat preset **unsigned terpisah** (Allowed formats: `pdf`, folder `pengumuman-pdf`), lalu isi `NEXT_PUBLIC_CLOUDINARY_PDF_PRESET` di Vercel dan **Redeploy**. Tanpa variabel ini kolom PDF di admin dinonaktifkan.
- Menghapus lampiran di form hanya melepasnya dari pengumuman; berkas tetap di Cloudinary (hapus manual di Media Library bila perlu). Berkas PDF berupa URL publik: jangan unggah dokumen rahasia.

## Bagikan dengan foto/brosur
- **Kegiatan** berfoto: tombol **WhatsApp** kini menyertakan tautan foto/brosur di teks (WhatsApp menampilkan pratinjau gambarnya), dan di HP muncul tombol **Bagikan + foto** yang mengirim berkas fotonya langsung lewat lembar bagikan (WhatsApp, Instagram, Telegram, dll.) beserta teks kegiatan. Bila perangkat tak mendukung berkas, otomatis jatuh ke WhatsApp berisi teks + tautan foto.
- **Pengumuman** berfoto: **Bagikan + foto ke aplikasi** mengirim fotonya; tombol WhatsApp/Facebook/Telegram memakai tautan halaman pengumuman yang sudah punya pratinjau foto (Open Graph).
- Foto yang tersimpan di Firestore (tanpa Cloudinary) tetap bisa dikirim sebagai berkas lewat lembar bagikan, tetapi tidak bisa dijadikan tautan di teks.
- Logika: `bagikanGambar` di `lib/bagikan.js`, `gambarBagikanUrl` di `lib/cdn.js`, `teksWA` di `lib/kalender.js`.

## Surat (Admin → Surat) — resmi & tidak resmi, atas nama yayasan / lembaga / unit
- **Atas nama**: Yayasan, Lembaga, Unit (sub unit), atau **Tanpa kop**. Kop lembaga/unit memakai nama, logo, dan (bila diisi di Admin → Lembaga: kolom *Alamat/Telepon/Email*) kontak lembaga itu sendiri; kosong = kontak yayasan. Kop unit menyebut induknya. Lembaga dicocokkan lewat **ID** (tahan ganti nama); jika lembaganya sudah dihapus, PDF **ditolak** (dulu diam-diam memakai kop yayasan; perbaikan ini juga berlaku untuk Undangan).
- **Ragam**: resmi (kop, nomor, lampiran, perihal, tembusan) atau tidak resmi (tanpa kop/nomor). **Bentuk**: surat dinas, atau bertajuk (SURAT TUGAS / KETERANGAN / REKOMENDASI).
- **Kerangka** (bisa diubah total): resmi umum, permohonan, pemberitahuan/edaran, tugas, keterangan, rekomendasi, surat biasa, atau kosong. Isi = **blok** yang bisa ditambah/diurutkan/dihapus: paragraf, daftar butir (1. / a. / •), dan rincian (label : isi; isi kosong = garis titik).
- **Nomor**: ketik sendiri, **otomatis**, atau tanpa nomor. Otomatis: `{no}/{kode}/{bulan}/{tahun}` (mis. `012/YBMG/SK/XI/2026`), urutan terpisah per kode & tahun. Tombol *Terbitkan nomor & simpan* menulis penghitung (`surat_nomor`), surat, dan audit dalam **satu transaksi**; rules hanya mengizinkan penghitung naik tepat +1. Nomor yang terbit tidak dipakai ulang walau suratnya dihapus. Setelah terbit, tanggal/kode/pola dikunci.
- Tanda tangan (maks. 3), "Mengetahui", stempel, tembusan, PDF (jsPDF), teks WhatsApp, duplikat, cari & filter status, muat bertahap (40 per halaman).
- Semua tambah/ubah/terbit/hapus tercatat di `audit_log`. Surat ikut **Cadangan**; penghitung nomor hanya diarsipkan (tidak dipulihkan agar urutan tidak mundur; setelah proyek dibangun ulang, cek nomor terakhir sebelum menerbitkan).
- **Wajib**: publikasikan ulang `firestore.rules` (koleksi baru `surat`, `surat_nomor`).
- Logika murni `lib/surat.js`, Firestore `lib/suratDb.js`, PDF `pdfSurat` di `lib/pdfdoc.js`, tes `tests/surat.test.js`.

### Perbaikan lanjutan hasil audit (Undangan)
- `firestore.rules`: koleksi `undangan` kini divalidasi (judul wajib, bentuk surat/kartu, jenis kop, maks. 3 penandatangan, maks. 30 rincian). **Publikasikan ulang rules.**
- Tambah/ubah/hapus undangan kini tercatat di `audit_log` dalam satu `writeBatch`, dan daftar undangan dibaca bertahap (40 per halaman, tombol "Muat undangan lebih lama") untuk menghemat kuota baca.
- `Kertas.kop` dibuat sinkron sehingga pemanggilan dari fungsi sinkron (`suratSatu`) tidak lagi bergantung pada kebetulan.

## Jenis huruf Surat & Undangan + font Arab (30 November 2026)

Admin → Surat dan Admin → Undangan punya pilihan **Jenis huruf** (Arial/Helvetica, Times New Roman, Calibri, Cambria, Verdana, Courier New) dan **Font tulisan Arab** (Amiri, Scheherazade New, Noto Naskh Arabic, Lateef, Noto Kufi Arabic).

- **Default dokumen baru: Times New Roman + Amiri.** Dokumen lama tanpa isian `fontSurat` tetap Arial supaya surat yang sudah terbit tidak berubah bila dicetak ulang. Disimpan sebagai `fontSurat` dan `fontArab`.
- Font Microsoft asli berlisensi dan tidak disertakan. Dipakai font bebas dengan lebar huruf yang sama persis: Liberation Serif (Times New Roman), Carlito (Calibri), Caladea (Cambria), Liberation Mono (Courier New). Verdana memakai DejaVu Sans yang **mirip, tidak identik**. Lisensi: `public/fonts/LICENSE-FONTS.txt`.
- Font Latin (`*.ttf`, ±20 KB) ditanam ke PDF. Bila berkas gagal dimuat, PDF berhenti dengan pesan jelas (tidak diam-diam memakai font lain).
- **Teks Arab di PDF** berupa **gambar** yang digambar canvas browser (`lib/arab.js`), karena jsPDF tidak bisa menyambung huruf Arab. Huruf menyambung dan harakat tepat, tetapi teks Arab di PDF **tidak bisa diseleksi/dicari**. Teks Latin tetap teks asli. Tulisan Arab dan Latin boleh bercampur dalam satu baris; baris Arab murni rata kanan.
- Font Arab (`public/fonts/arab-*.woff2`) hanya diunduh bila dokumen memuat huruf Arab. Ukuran huruf Arab dikali `skala` per font (`lib/fontArab.js`) agar seimbang dengan huruf Latin.
- **Tampilan aplikasi:** semua teks Arab di aplikasi memakai Amiri (`app/globals.css`, memakai `unicode-range` sehingga huruf Latin tidak terpengaruh dan berkas hanya diunduh bila ada huruf Arab di halaman).
- Belum didukung: tulisan Arab pada nama/jabatan penandatangan (kolom tanda tangan) dan pada notulen, LPJ, laporan kas, ucapan terima kasih (tetap Helvetica, huruf Arab dibuang).
- Menambah font Latin: letakkan `nama-regular|bold|italic|bolditalic.ttf` di `public/fonts/`, tambah satu baris di `FONT_SURAT` (`lib/fontSurat.js`). Font variabel tidak didukung jsPDF.

## Surat & Undangan: ukuran huruf, margin, kop
- **Ukuran huruf** (Admin → Surat/Undangan → Tampilan & kop): *Otomatis* (isi 12 pt, nama kop 14, alamat kop 10, penandatangan 12, tembusan 11; dasar Peraturan ANRI No. 5/2021 Pasal 76), *Manual* per bagian, atau *Sederhana* (Kecil/Sedang/Besar, perilaku lama). Dokumen lama tanpa isian `ukuranMode` dibaca sebagai Sederhana. Logika di `lib/ukuranSurat.js`.
- **Margin halaman** (surat & undangan bentuk surat): *Otomatis* kiri 3, kanan 2, atas 2, bawah 2,5 cm (ANRI Pasal 78), *Manual* (mm), atau *Sederhana* (rata, seperti dulu). Dokumen lama tanpa `marginMode` tetap margin lama. Kartu tidak terpengaruh.
- **Ukuran kertas** (Surat & Undangan → Tampilan & kop): surat/undangan bentuk surat memilih A4, F4/Folio (215 × 330 mm), Letter, atau Legal; kartu undangan memilih A5 atau A4 mendatar. Tersimpan di isian `ukuranKertas` (`lib/kertas.js`). Dokumen lama tanpa isian ini tetap tercetak A4 (surat) / A5 (kartu). Margin & ukuran huruf tidak berubah saat kertas diganti. Tidak perlu mengubah `firestore.rules`.
- **Unduh Word (.docx)** di samping tombol PDF pada Surat & Undangan (`lib/wordDoc.js`, pustaka `docx`, dimuat hanya saat tombol ditekan; jalankan `npm install` setelah memperbarui `package.json`). Isi, ukuran huruf, margin, kop, tanda tangan, stempel, dan ukuran kertas sama dengan PDF. Catatan: (1) font ditulis sebagai nama font Word (Times New Roman, Calibri, ...) dan harus terpasang di komputer pembuka; PDF menanam font pengganti sendiri; (2) tulisan Arab berupa teks yang bisa disunting (bukan gambar) memakai font Arab pilihan bila terpasang, bila tidak diganti font Arab bawaan Office; (3) nomor halaman hanya tampil dari halaman 2; (4) stempel melayang dan bisa digeser di Word. Daftar penerima undangan menjadi satu berkas Word dengan satu halaman per penerima.
- **Kop undangan** kini bisa *Unit (sub unit)* dan disimpan lewat ID lembaga (tahan ganti nama). **Wajib tempel ulang `firestore.rules`** (nilai `unit` pada `kopJenis` undangan); tanpa ini menyimpan undangan berkop unit ditolak.
- Konfirmasi Terapkan kerangka & Hapus (Surat/Undangan) memakai dialog di halaman (`lib/konfirmasi.js`, `components/KonfirmasiHost.jsx`), bukan `window.confirm`. Pemakaian `confirm()` di modul lain belum diganti.

## Perbaikan hasil audit keamanan (1 Desember 2026)

**URUTAN DEPLOY (penting):** (1) deploy aplikasi ke Vercel, (2) uji `firestore.rules` di Firebase Console → Rules Playground / Emulator, (3) baru **Publish** `firestore.rules`. Aplikasi baru tetap jalan dengan rules lama; rules baru menolak klien lama karena transaksi tanpa `logId`.

- **Jejak audit ditegakkan di rules, bukan hanya di klien.** Tulis/ubah/hapus `transactions` ditolak bila tidak disertai dokumen `audit_log` di batch/transaksi yang sama (`existsAfter`/`getAfter`: `waktu` = waktu server, `docId`, `koleksi`, `oleh` = akun login). Transaksi membawa `logId`; penghapusan memakai ID log `hapus_<id>` (varian `hapus2_`, `hapus3_`; lihat `lib/logHapus.js`). Pemulihan cadangan menulis jejak per transaksi (sebelum/sesudah). Bukti nota transaksi tidak lagi dihapus saat transaksi diubah/dihapus (arsip untuk jejak audit).
- **Rekening donasi** (`settings/profile.rekeningDonasi`) hanya bisa diubah **pemilik** (rules), dan perubahan profil kini masuk Riwayat. `settings/ringkasanKas` hanya bisa ditulis bendahara; "Bangun ulang" dan pemulihan dicatat; tombol **Verifikasi ringkasan** (Admin → Kas) membandingkannya dengan hitung ulang transaksi.
- **Peran admin** (Admin → Admin): *penuh* (bawaan, admin lama tidak berubah), *bendahara* (Kas, Donatur, nomor WhatsApp donatur), *humas* (identitas & konten situs). Ditegakkan di rules (`isBendahara`/`isKonten`); tab disembunyikan sesuai peran.
- **Email admin tidak lagi masuk data publik.** `createdBy`/`updatedBy` pada dokumen yang terbaca publik kini berisi UID. Untuk data lama: Admin → Admin → **Bersihkan email dari data publik** (sekali saja; memakai kuota baca).
- **Donasi umum → kas** memakai `runTransaction` (pengecekan "sudah ada?" ikut atomik): klik ganda / dua admin tidak menggandakan ringkasan.
- `stats_harian`: tanggal dokumen baru harus hari ini ±1 (UTC), mencegah pencemaran data statistik.
- Peringatan saat mengunggah nota: nota dianggap **publik** (ID nota ada di `transactions` yang terbaca publik).
- Tes baru: `logHapus`, `peran`, `ringkasanBanding`, `cadanganBatch`, `privasi`.

**Masih perlu tindakan Anda (di luar kode):** batasi preset Cloudinary unsigned (format, ukuran, folder) dan aktifkan App Check bertahap; pertimbangkan login Google dengan 2-Step Verification dan nonaktifkan sign-up publik / email+password di Firebase Authentication; jalankan `npm audit` (periksa `jspdf` dan keluarga Next 14) lalu perbarui; hapus berkas nyasar `.github/workflows/package-lock` (1 byte); CSP masih *Report-Only* tanpa tujuan laporan. Pembatasan pemulihan cadangan "hanya pemilik" tetap di UI (rules tidak bisa membedakan pemulihan dari tulisan biasa), tetapi kini setiap transaksi yang dipulihkan meninggalkan jejak.


## Panel admin tahan refresh (tab & draf isian)
- **Tab aktif** disimpan di hash URL (`/admin#kas`) dan sessionStorage, jadi refresh tidak kembali ke Identitas. Peran tanpa izin ke tab itu otomatis dialihkan ke tab pertama yang boleh.
- **Draf isian** semua form admin disimpan otomatis ke sessionStorage (±0,3 detik setelah mengetik, dan segera saat halaman di-refresh/ditutup). Dipulihkan dengan banner "Buang draf"; dihapus setelah berhasil disimpan, saat Batal, atau saat Keluar. Draf terikat ke akun, kedaluwarsa 12 jam, dan hilang saat tab ditutup.
- Editor Surat/Undangan/Notulen dan kegiatan kepanitiaan (beserta sub-tabnya) kembali terbuka di dokumen yang sama.
- Tidak bisa dipulihkan: file foto yang dipilih tetapi belum diunggah (galeri massal, tanda tangan/stempel) — pilih ulang. Foto yang sudah diunggah ikut terpulihkan.
- Logika di `lib/draf.js`, `lib/useDraf.js`, `components/DrafBanner.jsx`; tes di `tests/draf.test.js`.

## Surat atas nama Panitia kegiatan (kop kepanitiaan)
- **Admin → Surat → 2. Atas nama & kop → Atas nama Panitia kegiatan**: kop mengikuti contoh surat kepanitiaan — judul tebal (bawaan `PANITIA PENYELENGGARAAN`), nama acara, lokasi/penyelenggara, lalu **kotak sekretariat**. Logo di kiri.
- Pilih **Kegiatan berkepanitiaan** untuk mengisi nama acara, lokasi, serta penandatangan **Ketua** dan **Sekretaris** otomatis dari struktur panitia (hanya saran, tetap bisa diubah). Bisa juga diisi manual.
- **Lembaga/masjid induk** (opsional) memberi logo dan alamat/telepon sekretariat; bila kosong dipakai data yayasan. Teks kotak sekretariat bisa diketik sendiri.
- Berlaku untuk PDF, Word, dan teks WhatsApp. Undangan lama yang memakai kop panitia tidak berubah.
- **Wajib**: tempel ulang `firestore.rules` ke Firestore → Rules → Publish (jenis kop `panitia` ditambahkan pada aturan surat); tanpa ini surat berkop panitia ditolak saat disimpan.

## Program, jadwal Jumat, dan imam rawatib
- Admin → **Program Yayasan & Unit**, **Jadwal Jumat** (ada giliran otomatis), **Imam Rawatib**. Semuanya tampil publik di beranda dan bisa dimatikan di tab Tampilan.
- Setelah memasang pembaruan, tempel ulang `firestore.rules` ke Firebase Console lalu Publish.
