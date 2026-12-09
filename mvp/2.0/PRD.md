# PRD MVP 2.0 · Layar Ucapan

| | |
| --- | --- |
| Status | Draf untuk ditinjau |
| Versi dokumen | 0.1 · 9 Desember 2026 |
| Pemilik produk | Jonathan Alphabert |
| Desain | Halaman "MVP 2 · Produk multi-event" di [kanvas desain](../design/README.md) |
| Dokumen terkait | [Arsitektur](arsitektur.md) · [Desain database](database.md) · [Migrasi database](../../server/migrasi/README.md) · [MVP 1.0](../1.0/README.md) |

"Layar Ucapan" masih nama kerja. Bagian bertanda **[PERLU DIPUTUSKAN]** dikumpulkan di [Pertanyaan terbuka](#13-pertanyaan-terbuka).

## 1. Ringkasan

MVP 1 membuktikan satu hal: tamu yang menulis ucapan dari ponsel, lalu melihat ucapannya muncul sebagai kartu di layar besar beserta efek, membuat acara terasa lebih hidup. Masalahnya, MVP 1 hanya bisa dipakai untuk satu acara Natal di satu server, dengan warna, efek, dan teks yang tertanam di kode.

MVP 2 mengubahnya menjadi produk berbayar yang bisa dipakai banyak penyelenggara untuk banyak jenis acara:

- Satu website melayani banyak event. Satu akun bisa punya banyak event.
- Satu event punya beberapa moderator, masing-masing masuk dengan kode event dan PIN sendiri.
- Tampilan bisa diatur penuh per event: tema, latar (bawaan atau unggahan sendiri), gaya kartu, animasi kartu, dan paket efek.
- Pengaturan MVP 1 (selfie, mode senyap, penyaring kata kasar) menjadi pengaturan per event.
- Fitur pendukung operasional: status layar, mode latihan, file QR siap cetak, rekap setelah acara, dan peran panitia.

Esensinya tidak berubah: **tamu tidak perlu login, ucapan bergiliran sebagai kartu di layar, dan tamu bisa meramaikan layar dengan efek.**

## 2. Latar belakang dan masalah

| Di MVP 1 | Akibatnya | Jawaban MVP 2 |
| --- | --- | --- |
| Satu instalasi = satu acara | Setiap acara baru butuh server dan deploy sendiri | Multi-event dalam satu platform, event dibuat dari dasbor |
| Tema Natal tertanam di kode | Tidak bisa dipakai untuk Lebaran, pernikahan, dan acara lain | 11 tema bawaan plus latar unggahan sendiri |
| Satu PIN moderasi bersama | Tidak tahu siapa yang menyetujui atau menyembunyikan ucapan | Moderator bernama dengan PIN masing-masing, riwayat mencatat pelaku |
| Penyimpanan file JSON di satu server | Tidak aman untuk banyak acara bersamaan, sulit dicadangkan | PostgreSQL, Redis, object storage |
| Operator tidak tahu kondisi layar | Layar terputus baru ketahuan saat tamu protes | Status layar real-time di dasbor |
| Tidak ada keluaran setelah acara | Ucapan dan foto hilang begitu acara selesai | Buku ucapan PDF, ZIP foto, daftar ucapan |
| Gratis, tanpa akun | Tidak ada model bisnis | Paket berbayar per event dan langganan organisasi |

## 3. Tujuan dan non-tujuan

### Tujuan

1. Penyelenggara bisa membuat, menata, dan menjalankan event sendiri dari dasbor, tanpa bantuan teknis, dalam waktu kurang dari 15 menit.
2. Satu server sanggup menjalankan banyak event sekaligus tanpa saling mengganggu.
3. Operator selalu tahu kondisi acara yang sedang berjalan: layar, antrean moderasi, dan jumlah ponsel terhubung.
4. Ada alasan yang jelas untuk membayar: tanpa batas ucapan, tanpa tanda air, latar sendiri, dan rekap setelah acara.

### Non-tujuan (tidak dikerjakan di MVP 2)

- Aplikasi native iOS atau Android. Semua halaman berupa web.
- Login untuk tamu, akun tamu, atau profil tamu.
- Jasa cetak fisik. Kita hanya menyediakan file siap cetak.
- Editor tema bebas (drag-and-drop) atau efek animasi buatan pengguna. Organisasi hanya bisa mengunggah gambar PNG sebagai efek (P2).
- Video kilas balik setelah acara (terlalu berat di server untuk tahap ini).
- Integrasi siaran langsung (OBS, YouTube) di luar membuka `/w/KODE` di browser.
- Multi-bahasa antarmuka. MVP 2 hanya berbahasa Indonesia.

## 4. Pengguna dan peran

| Peran | Siapa | Cara masuk | Bisa apa |
| --- | --- | --- | --- |
| **Pemilik** | Pembuat event, yang membayar | Email (tautan masuk atau kode OTP) | Semuanya, termasuk paket, tagihan, mengundang panitia, menghapus event |
| **Panitia** | Rekan pemilik, diundang lewat email | Email (akun sendiri) | Mengubah tampilan dan fitur, mengelola moderator, moderasi, mengunduh rekap. Tidak bisa menyentuh tagihan, menghapus event, atau mengundang panitia lain |
| **Moderator** | Tim multimedia atau relawan saat acara | Kode event + PIN 6 digit | Moderasi ucapan dan mode tenang, sesuai izin masing-masing |
| **Tamu** | Siapa pun yang memindai QR | Tanpa login | Mengirim ucapan, selfie (bila diizinkan), dan efek |
| **Layar** | Perangkat yang membuka `/w/KODE` | Kode event + kunci layar | Menampilkan ucapan dan efek |

Matriks hak akses lengkap ada di artboard `MVP2-Tim`. Sumber kebenarannya ada di tabel ini dan di [F-TIM](#610-tim-dan-akses).

## 5. Ruang lingkup dan prioritas

- **P0**: wajib ada saat rilis berbayar pertama.
- **P1**: sebaiknya ada saat rilis, boleh menyusul dalam 1–2 bulan.
- **P2**: setelah ada pelanggan yang membayar.

| Area | P0 | P1 | P2 |
| --- | --- | --- | --- |
| Akun | Masuk lewat email, dasbor daftar event | | Login Google |
| Event | Buat, ubah, siklus hidup, kode event | Duplikat event | Event berulang |
| Tampilan | 11 tema bawaan, 3 latar per tema, unggah latar, 4 gaya kartu, 4 animasi, paket efek per tema | Pustaka latar organisasi | Logo di layar, efek PNG sendiri |
| Fitur event | Batas karakter, penyaring kata kasar per event, selfie, mode senyap, mode tenang, efek | | Jadwal mode tenang otomatis |
| Moderasi | Moderator bernama dan PIN, riwayat dengan pelaku, ganti event tanpa keluar | | |
| Operasional | Status layar, Bagikan & QR (PDF siap cetak, PNG) | Mode latihan | |
| Setelah acara | Daftar ucapan (XLSX), ZIP foto | Buku ucapan PDF, tautan galeri keluarga | |
| Tim | | Panitia (co-owner) | |
| Bisnis | Paket Uji coba dan Per Event, pembayaran QRIS | Paket Organisasi | Faktur pajak |

## 6. Kebutuhan fungsional

Setiap kebutuhan punya ID supaya bisa dirujuk dari tiket dan commit.

### 6.1 Akun dan masuk

- **F-AKUN-01** Pemilik dan panitia masuk dengan email: tautan masuk sekali pakai (berlaku 15 menit) atau kode OTP 6 digit. Tidak ada kata sandi.
- **F-AKUN-02** Sesi bertahan 30 hari di perangkat yang sama, bisa dikeluarkan dari semua perangkat.
- **F-AKUN-03** Dasbor menampilkan event yang sedang Langsung di bagian atas (statistik singkat, QR, tautan), lalu daftar semua event milik atau yang diikuti pengguna.
- **F-AKUN-04** Pengguna bisa menghapus akunnya. Event miliknya ikut diarsipkan lalu dihapus sesuai masa arsip.

### 6.2 Event dan siklus hidup

- **F-EVENT-01** Membuat event dengan: nama, jenis acara (menentukan tema awal), tanggal dan jam mulai, zona waktu, dan kode event.
- **F-EVENT-02** Kode event: 4–12 karakter huruf besar dan angka, unik di seluruh platform, disarankan otomatis dari nama. Kode bisa diganti selama event belum Langsung.
- **F-EVENT-03** Status event:

  | Status | Arti | Tamu | Layar |
  | --- | --- | --- | --- |
  | Draf | Sedang disiapkan | "Acara belum dibuka" | Pratinjau saja |
  | Terjadwal | Siap, menunggu jam mulai | "Acara dimulai pukul …" | Menampilkan QR dan ajakan |
  | Langsung | Sedang berjalan | Formulir aktif | Ucapan bergiliran |
  | Selesai | Ditutup pemilik atau otomatis | "Terima kasih, acara sudah selesai" | Ucapan terakhir tetap berputar sampai ditutup |
  | Arsip | Masa unduh rekap | Halaman tidak tersedia | Tidak tersedia |

- **F-EVENT-04** Event Terjadwal otomatis menjadi Langsung pada jam mulai, atau dimulai manual lebih awal. Event Langsung otomatis Selesai 12 jam setelah ucapan terakhir, atau ditutup manual.
- **F-EVENT-05** Kuota paket baru terpakai saat event pertama kali Langsung. Draf, Terjadwal, dan mode latihan tidak memakai kuota.
- **F-EVENT-06** Jenis acara yang tersedia: Natal, Lebaran, Imlek, Pernikahan, Ulang tahun, Wisuda, Paskah, Ramadan, Tahun Baru, Gathering kantor, Umum. Jenis acara hanya mengisi tema dan teks awal, semuanya bisa diubah.

### 6.3 Studio tampilan

Desain: `MVP2-Studio` (interaktif).

- **F-TAMPIL-01** Pratinjau layar 16:9 yang berubah langsung saat pengaturan diganti, termasuk tombol "Coba efek".
- **F-TAMPIL-02** Tema: 11 tema bawaan. Tema menentukan warna latar, kertas, tinta, aksen, ornamen gantung, segel kartu, teks layar kosong, teks ajakan, dan paket 5 efek.
- **F-TAMPIL-03** Latar: 3 latar bawaan per tema, atau unggah gambar sendiri (paket berbayar). Aturan unggah latar:
  - Hanya pemilik dan panitia. Moderator tidak bisa mengganti latar.
  - JPG, PNG, atau WebP, maks. 10 MB. HEIC ditolak dengan pesan yang jelas.
  - Server mengubahnya menjadi WebP 1920 × 1080 dan membuang EXIF/GPS.
  - Rasio bukan 16:9: pengguna menggeser bingkai potong. Gambar tidak pernah ditarik atau gepeng.
  - Lapisan gelap 0–70% (bawaan 45%). Bila latar terlalu terang untuk kartu Kaca, Minimal, atau layar kosong, Studio memberi peringatan dan menyarankan redup minimal 30% atau kartu Kertas.
  - Wajib centang "Saya berhak memakai gambar ini".
  - Saat event Langsung, latar baru masuk dengan memudar 1 detik setelah kartu yang sedang tampil selesai, tidak pernah di tengah animasi.
  - Bila latar gagal dimuat di layar, layar memakai warna dasar tema dan ucapan tetap berjalan.
- **F-TAMPIL-04** Gaya kartu: Kertas (bawaan, seperti MVP 1), Polaroid, Kaca, Minimal.
- **F-TAMPIL-05** Animasi kartu: Tumpuk (bawaan, siklus MVP 1: diangkat 380 ms, diselipkan 450 ms, diam 5 detik), Jatuh, Geser, Pudar. Semua animasi punya versi reduced motion (hanya memudar).
- **F-TAMPIL-06** Efek: tiap tema membawa 5 efek. Pemilik bisa mematikan efek tertentu, tetapi minimal satu efek tetap aktif bila fitur efek dinyalakan.
- **F-TAMPIL-07** Perubahan tampilan tersimpan sebagai draf dan baru dikirim ke layar setelah "Terapkan ke layar". Saat event belum Langsung, perubahan langsung berlaku.
- **F-TAMPIL-08** (P2) Logo penyelenggara di layar dan halaman tamu. Efek dari gambar PNG sendiri (paket Organisasi).

### 6.4 Fitur event

Desain: `MVP2-Fitur`.

- **F-FITUR-01** Batas karakter: nama 20–40 (bawaan 40), ucapan 60–140 (bawaan 100).
- **F-FITUR-02** Penyaring kata kasar: memakai mesin MVP 1 (`server/src/kataKasar`) dengan semua penyamaran yang sudah ditangani. Per event bisa menambah kata dan mengecualikan kata (misalnya nama tamu). Perilaku sama dengan MVP 1: nama kasar diganti nama pengganti (bawaan "Seseorang"), ucapan kasar langsung diturunkan dan bisa dipulihkan moderator.
- **F-FITUR-03** Selfie: aktif atau nonaktif per event. Ucapan berfoto selalu masuk antrean moderasi. Persetujuan foto tertulis di formulir dan bisa diubah teksnya. Moderator juga bisa mematikan selfie saat acara (perilaku "Izin selfie" MVP 1).
- **F-FITUR-04** Mode senyap (dari MVP 1): semua ucapan baru, termasuk tanpa foto, ditahan di antrean sampai disetujui. Bisa menjadi pengaturan bawaan event ("Ucapan tanpa foto: langsung tampil / tunggu persetujuan") dan bisa dinyalakan moderator saat acara. Selama ditahan, ucapan tanpa foto belum bisa mengirim efek.
- **F-FITUR-05** Mode tenang (baru): layar berganti ke teks tenang (misalnya "Mari berdoa bersama") dan efek berhenti, misalnya saat doa, sambutan, atau ijab kabul. Ucapan tetap masuk antrean. Berakhir otomatis setelah 10, 20, atau 30 menit, atau manual.
  > Mode senyap dan mode tenang adalah dua hal berbeda. Mode senyap mengatur **apakah ucapan perlu disetujui**, mode tenang mengatur **apa yang tampil di layar**. Keduanya bisa aktif bersamaan.
- **F-FITUR-06** Efek: aktif atau nonaktif. Token efek mengikuti MVP 1: diberikan bersama ack ucapan, bisa dipakai berulang selama 10 menit, jeda 3 detik antar efek. Layar menampilkan maksimal dua efek bersamaan.
- **F-FITUR-07** Kunci layar: kode acak 6 karakter (contoh `7K2-Q9P`) yang diminta saat membuka `/w/KODE` pertama kali di perangkat baru, supaya orang lain tidak bisa menampilkan layar event. Bisa dibuat ulang, dan semua layar lama ikut terputus.

### 6.5 Halaman tamu `/k/KODE`

Desain: `MVP2-Kirim-*`, `MVP2-TemaKirim`.

- **F-TAMU-01** Formulir sama dengan MVP 1: nama, ucapan, selfie opsional, tombol kirim yang terkunci saat mengirim, isi formulir tetap ada bila gagal.
- **F-TAMU-02** Warna, ornamen, dan tombol efek mengikuti tema event. Tombol efek berlatar gelap supaya ikon terang tetap terlihat.
- **F-TAMU-03** Setelah terkirim: pesan sukses dengan salam sesuai tema, grid efek "Ramaikan layar", dan tombol "Tulis ucapan lain".
- **F-TAMU-04** Event belum dibuka, sudah selesai, atau kode salah: pesan yang jelas, bukan halaman error.
- **F-TAMU-05** Uji coba gratis yang sudah melewati 50 ucapan: ucapan tetap diterima dan tersimpan, tetapi tamu diberi tahu bahwa ucapan akan tampil setelah penyelenggara meningkatkan paket.
- **F-TAMU-06** Halaman harus nyaman di ponsel murah: total muatan awal maks. 200 KB terkompresi (di luar font), tetap berfungsi di jaringan 3G.

### 6.6 Layar `/w/KODE`

Desain: `MVP2-Wall-*`, `MVP2-TemaWall`.

- **F-LAYAR-01** Panggung 1920 × 1080 yang diskalakan ke ukuran layar. Struktur sama dengan MVP 1: tumpukan kartu, segel di atas kartu, ornamen gantung, efek di sisi kiri atau kanan, QR dan kode event di sisi seberangnya.
- **F-LAYAR-02** Antrean dan perulangan sama dengan MVP 1: ucapan baru tampil setelah kartu aktif selesai, lalu perulangan koleksi berlanjut. Satu ucapan saja: kartu tetap tampil.
- **F-LAYAR-03** Layar mengirim sinyal setiap 10 detik. Bila koneksi putus, layar terus memutar ucapan yang sudah ada, mencoba tersambung ulang, dan mengejar ucapan yang tertinggal setelah tersambung.
- **F-LAYAR-04** Uji coba gratis: tanda air kecil "Layar Ucapan" di pojok layar.
- **F-LAYAR-05** Jumlah layar per event dibatasi paket (bawaan Per Event: 3 layar).
- **F-LAYAR-06** Mode uji MVP 1 (`?demo=1`, `?debug=1`) tetap ada untuk pemilik dan panitia.

### 6.7 Moderasi `/m`

Desain: `MVP2-ModeratorMasuk`, `MVP2-Moderasi`.

- **F-MOD-01** Masuk: kode event, lalu identitas event ditampilkan (nama, tema) supaya moderator yakin event-nya benar, lalu PIN 6 digit.
- **F-MOD-02** PIN dikunci 5 menit setelah 5 kali salah (sama dengan MVP 1), dihitung per moderator dan per alamat IP.
- **F-MOD-03** Sesi moderator berlaku 12 jam. Moderator yang memegang beberapa event cukup memasukkan kode dan PIN tiap event sekali, lalu bisa berpindah event dari header tanpa keluar. Header menunjukkan jumlah ucapan yang menunggu di tiap event.
- **F-MOD-04** Keputusan sama dengan MVP 1: Tampilkan (dengan foto), Tanpa foto, Sembunyikan, Batalkan, Pulihkan.
- **F-MOD-05** Riwayat keputusan mencatat nama pelaku dan waktunya, termasuk mode senyap, mode tenang, dan izin selfie. Riwayat tidak bisa diubah atau dihapus moderator.
- **F-MOD-06** Izin per moderator: boleh moderasi, boleh mode tenang. Moderator yang dicabut langsung terputus dari semua sesinya.
- **F-MOD-07** Bila dua moderator memutuskan ucapan yang sama hampir bersamaan, keputusan pertama yang menang dan moderator kedua diberi tahu.

### 6.8 Status layar saat acara

Desain: `MVP2-StatusLayar`.

- **F-STATUS-01** Halaman "Saat acara" untuk pemilik dan panitia, diperbarui otomatis tiap 5 detik.
- **F-STATUS-02** Per layar: nama layar (bisa diubah), status Online / Lambat (sinyal terakhir 10–30 detik lalu) / Terputus (lebih dari 30 detik), kapan terakhir sinkron, jumlah ucapan yang tertinggal, resolusi dan browser.
- **F-STATUS-03** Peringatan merah di bagian atas bila ada layar terputus, dengan tautan ke langkah menyambung ulang. Tombol "Muat ulang" mengirim perintah muat ulang ke layar yang masih tersambung.
- **F-STATUS-04** Angka: ponsel terhubung (sekarang dan puncak), ucapan masuk, tampil, disembunyikan, menunggu (dan yang terlama), efek dikirim.
- **F-STATUS-05** Grafik ucapan per 5 menit, dengan rentang mode tenang ditandai.
- **F-STATUS-06** Daftar moderator: aktif sekarang atau terakhir aktif, dan jumlah keputusan.

### 6.9 Bagikan dan QR

Desain: `MVP2-Bagikan`.

- **F-BAGI-01** Tautan tamu `[domain]/k/KODE`, kode event, dan QR, dengan tombol Salin, Bagikan ke WhatsApp, dan Unduh QR (PNG dan SVG).
- **F-BAGI-02** File siap cetak, dibuat otomatis dari tema event. **Kita tidak menyediakan jasa cetak.**

  | File | Format | Ukuran |
  | --- | --- | --- |
  | Poster | PDF | A4 dan A5 |
  | Kartu meja (tenda lipat) | PDF | 10 × 7 cm, 4 kartu per A4, garis lipat dan potong |
  | Story WhatsApp / Instagram | PNG | 1080 × 1920 |
  | Slide proyektor | PNG dan PDF | 1920 × 1080 |

- **F-BAGI-03** PDF dengan teks dan QR vektor. Tersedia versi bleed 3 mm dengan tanda potong (percetakan) dan versi tanpa bleed (printer biasa). QR harus terbaca minimal pada ukuran 3 cm.
- **F-BAGI-04** Teks ajakan bisa diubah (maks. 40 karakter). Bila kode, tema, atau teks berubah, file dibuat ulang dan file lama ditandai "versi lama".

### 6.10 Tim dan akses

Desain: `MVP2-Tim`.

- **F-TIM-01** Pemilik mengundang panitia lewat email. Undangan berlaku 7 hari dan bisa dibatalkan.
- **F-TIM-02** Panitia hanya bisa mengakses event tempat ia diundang, bukan event lain milik pemilik.
- **F-TIM-03** Batas panitia: Per Event maks. 3, Organisasi maks. 10.
- **F-TIM-04** Hak akses:

  | Tindakan | Pemilik | Panitia | Moderator |
  | --- | --- | --- | --- |
  | Mengubah tampilan, tema, latar, efek | Ya | Ya | Tidak |
  | Mengubah fitur (selfie, filter kata, batas) | Ya | Ya | Tidak |
  | Menambah dan mencabut moderator | Ya | Ya | Tidak |
  | Moderasi ucapan | Ya | Ya | Sesuai izin |
  | Mode tenang dan mode senyap | Ya | Ya | Sesuai izin |
  | Melihat status layar | Ya | Ya | Ya |
  | Mengunduh rekap dan foto | Ya | Ya | Tidak |
  | Mengundang panitia lain | Ya | Tidak | Tidak |
  | Membeli paket, tagihan, menghapus event | Ya | Tidak | Tidak |

### 6.11 Mode latihan

Desain: `MVP2-Latihan`.

Gladi dengan ucapan tes sebelum acara. Beban servernya kecil. Risiko yang dijaga adalah latihan dipakai sebagai event gratis.

- **F-LATIH-01** Bisa dimulai dari event berstatus Draf atau Terjadwal.
- **F-LATIH-02** Batas: maks. 30 ucapan, 2 jam per sesi, 2 sesi per event, 1 layar, 10 ponsel.
- **F-LATIH-03** Selfie dimatikan selama latihan, jadi tidak ada unggahan ke penyimpanan.
- **F-LATIH-04** Ucapan latihan disimpan sementara di Redis dan hilang sendiri. Tidak masuk PostgreSQL, rekap, atau statistik.
- **F-LATIH-05** Layar menampilkan pita kuning "LATIHAN" dengan hitungan ucapan dan sisa waktu, plus tanda air "LATIHAN" di tengah.
- **F-LATIH-06** Rate limit sama dengan event asli. Saat event menjadi Langsung, sesi latihan langsung berakhir.

### 6.12 Rekap setelah acara

Desain: `MVP2-Rekap`.

- **F-REKAP-01** Tersedia setelah event Selesai, selama masa arsip paket.
- **F-REKAP-02** Buku ucapan PDF (P1): sampul bertema, ukuran A5, urutan sesuai waktu atau abjad nama, opsi sertakan foto, jam kirim, dan kata pengantar.
- **F-REKAP-03** ZIP semua foto ukuran asli, nama file berisi nama pengirim.
- **F-REKAP-04** Daftar ucapan XLSX: nama, ucapan, jam, status moderasi, efek yang dikirim.
- **F-REKAP-05** Tautan galeri baca-saja untuk keluarga (P1), berlaku selama masa arsip.
- **F-REKAP-06** Hanya ucapan yang pernah tampil di layar yang masuk rekap. Ucapan yang disembunyikan tidak pernah masuk buku.
- **F-REKAP-07** Sorotan: puncak ponsel terhubung, efek terbanyak, ucapan pertama, jumlah moderator dan keputusan.
- **F-REKAP-08** Setelah masa arsip, foto dihapus permanen. Tamu yang meminta fotonya dihapus lebih awal bisa diurus pemilik dari daftar ucapan.

### 6.13 Paket dan pembayaran

Desain: `MVP2-Paket`.

| | Uji coba | Per Event | Organisasi |
| --- | --- | --- | --- |
| Harga | Gratis | [HARGA] / event | [HARGA] / bulan |
| Event | 1 | 1 per kuota | Maks. 10 per bulan |
| Ucapan tampil | Maks. 50 | Tanpa batas selama 3 hari | Tanpa batas |
| Moderator | 1 | Maks. 5 | Maks. 20 per event |
| Panitia | 0 | Maks. 3 | Maks. 10 |
| Layar | 1 | 3 | 5 |
| Tema dan efek | 4 tema | Semua | Semua |
| Unggah latar | Tidak | Ya | Ya + pustaka latar |
| Tanda air | Ya | Tidak | Tidak |
| Rekap dan arsip | Tidak | 30 hari | 1 tahun |

- **F-BAYAR-01** Pembayaran lewat payment gateway Indonesia (QRIS, virtual account, e-wallet) **[PERLU DIPUTUSKAN: Midtrans atau Xendit]**.
- **F-BAYAR-02** Paket Per Event dibeli sebagai kredit. Kredit terpakai saat event pertama kali Langsung dan berlaku 3 hari sejak itu.
- **F-BAYAR-03** Status pembayaran hanya berubah lewat webhook gateway yang terverifikasi tanda tangannya, bukan dari redirect browser.
- **F-BAYAR-04** Event uji coba bisa ditingkatkan ke Per Event kapan saja, termasuk saat sedang Langsung, tanpa memutus layar.

## 7. Kebutuhan non-fungsional

| Kategori | Kebutuhan |
| --- | --- |
| Kapasitas | Satu event: 1.000 ponsel terhubung, 30 ucapan per detik saat puncak, 5 layar. Platform tahap awal: 50 event Langsung bersamaan di satu server |
| Latensi | Ucapan tanpa moderasi sampai ke layar maks. 1 detik (p95). Efek sampai ke layar maks. 500 ms (p95) |
| Ketersediaan | 99,5% per bulan. Gangguan server tidak boleh menghentikan layar yang sedang memutar ucapan |
| Ketahanan data | Ucapan yang sudah di-ack tidak boleh hilang. Cadangan database harian, disimpan 14 hari |
| Keamanan | PIN dan kunci layar di-hash (argon2id). Semua lalu lintas lewat HTTPS. Rate limit per IP dan per perangkat. Isolasi data antar event diuji otomatis |
| Privasi | Sesuai UU Pelindungan Data Pribadi: persetujuan foto tertulis, EXIF/GPS dibuang, data dihapus setelah masa arsip, alamat IP disimpan dalam bentuk hash |
| Aksesibilitas | Halaman tamu dan dasbor memenuhi WCAG 2.1 AA: kontras, ukuran sentuh 44 px, label formulir, reduced motion |
| Perangkat | Tamu: Chrome Android 90+, Safari iOS 15+. Layar: Chrome, Edge, dan browser Smart TV berbasis Chromium dari 3 tahun terakhir |

## 8. Metrik keberhasilan

| Metrik | Target 3 bulan setelah rilis |
| --- | --- |
| Event berbayar | 30 event |
| Uji coba yang menjadi berbayar | 20% |
| Waktu membuat event sampai Langsung | Median di bawah 15 menit |
| Tamu yang mengirim ucapan / tamu yang membuka formulir | Di atas 60% |
| Layar terputus lebih dari 1 menit selama acara | Di bawah 5% event |
| Tiket bantuan per event berbayar | Di bawah 0,3 |

## 9. Rencana rilis

| Tahap | Isi | Kriteria selesai |
| --- | --- | --- |
| **M1 · Fondasi** | PostgreSQL, Redis, object storage. Akun email, dasbor, buat event, kode event, siklus hidup. Moderator bernama dengan PIN. `/k`, `/w`, `/m` per event dengan tema Natal MVP 1 | Dua event berjalan bersamaan di satu server tanpa saling bocor. Semua fitur MVP 1 berfungsi per event |
| **M2 · Tampilan** | Studio, 11 tema, latar bawaan dan unggahan, gaya kartu, animasi, paket efek | Event Natal Gereja Bethany 2026 bisa dibuat ulang di MVP 2 dengan hasil yang sama dengan MVP 1 |
| **M3 · Operasional** | Status layar, Bagikan & QR, mode latihan, moderasi multi-event, mode tenang | Uji coba tertutup di 3 acara nyata |
| **M4 · Berbayar** | Paket, pembayaran, kuota, tanda air, rekap XLSX dan ZIP | Rilis publik |
| **M5 · Penyempurnaan** | Panitia, buku ucapan PDF, galeri keluarga, paket Organisasi | Sesuai prioritas P1 |

## 10. Migrasi dari MVP 1

- Kode MVP 1 tetap berjalan di `master` sampai MVP 2 lulus M2. Rute lama `/kirim`, `/wall`, `/moderasi` dialihkan ke `/k/KODE`, `/w/KODE`, `/m` untuk event bawaan hasil migrasi.
- Data `ucapan.json` dan `pengaturan.json` diimpor menjadi satu event bertema Natal dengan skrip satu kali. Foto dipindahkan ke object storage dengan nama file (hash SHA-256) yang sama.
- Modul yang dipakai ulang: penyaring kata kasar, pipeline foto sharp, siklus kartu dan efek di `/wall`, alur token efek.

## 11. Risiko dan mitigasi

| Risiko | Dampak | Mitigasi |
| --- | --- | --- |
| Wi-Fi tempat acara buruk | Layar terputus, tamu gagal kirim | Layar tetap memutar ucapan saat terputus dan mengejar setelah tersambung. Formulir mencoba ulang otomatis. Status layar memberi peringatan cepat |
| Konten tidak pantas tampil di acara | Penyelenggara malu, kehilangan pelanggan | Penyaring kata kasar bawaan, selfie selalu dimoderasi, mode senyap, riwayat dengan pelaku |
| Mode latihan dipakai sebagai event gratis | Pendapatan hilang | Batas ketat dan pita "LATIHAN" yang tidak bisa dimatikan |
| Latar unggahan melanggar hak cipta | Tuntutan hukum | Wajib konfirmasi hak, tombol laporkan, penghapusan cepat |
| Puncak ucapan serentak (misalnya setelah MC mengajak) | Server melambat | Rate limit, antrean di Redis, uji beban 1.000 ponsel per event sebelum rilis |
| Kebocoran data antar event | Pelanggaran privasi | Semua query wajib membawa `event_id`, uji isolasi otomatis, opsi Row Level Security PostgreSQL |

## 12. Di luar cakupan, dicatat untuk nanti

- Login Google dan Apple.
- Event berulang (misalnya ibadah mingguan) dengan pengaturan yang sama.
- API publik dan webhook untuk EO.
- Moderasi otomatis foto dengan model AI.
- Polling atau kuis langsung di layar yang sama.

## 13. Pertanyaan terbuka

| No. | Pertanyaan | Catatan |
| --- | --- | --- |
| 1 | Nama produk dan domain | "Layar Ucapan" dan `[domain]` masih nama kerja |
| 2 | Harga paket Per Event dan Organisasi | `[HARGA]` di desain |
| 3 | Payment gateway: Midtrans atau Xendit | `[METODE PEMBAYARAN]` di desain |
| 4 | Masa berlaku Per Event 3 hari: cukup untuk pernikahan dengan resepsi di hari berbeda? | Bisa jadi 7 hari |
| 5 | Jeda efek | Kode MVP 1 memakai 3 detik, artboard `MVP2-Kirim-Imlek` dan `MVP2-TemaKirim` masih menulis 2 detik. PRD memakai 3 detik, desain perlu disesuaikan |
| 6 | Apakah ucapan uji coba yang melewati 50 tetap tampil setelah ditingkatkan, atau hanya ucapan baru? | Usulan: semua yang tersimpan langsung masuk antrean tampil |
| 7 | Siapa yang menanggung data tamu secara hukum (pengendali data)? | Usulan: penyelenggara sebagai pengendali, Layar Ucapan sebagai prosesor. Perlu syarat layanan dan kebijakan privasi |

## Lampiran A · Peta artboard desain

| Artboard | Kebutuhan |
| --- | --- |
| `MVP2-Alur` | Peta produk dan siklus hidup event |
| `MVP2-Dashboard` | F-AKUN-03 |
| `MVP2-BuatEvent` | F-EVENT-01, F-EVENT-02, F-EVENT-06 |
| `MVP2-Paket` | 6.13 |
| `MVP2-Studio` | 6.3 |
| `MVP2-Fitur` | 6.4, F-MOD-06 |
| `MVP2-ModeratorMasuk` | F-MOD-01 |
| `MVP2-Moderasi` | 6.7 |
| `MVP2-Wall-*`, `MVP2-TemaWall` | 6.6 |
| `MVP2-Kirim-*`, `MVP2-TemaKirim` | 6.5 |
| `MVP2-StatusLayar` | 6.8 |
| `MVP2-Bagikan` | 6.9 |
| `MVP2-Tim` | 6.10 |
| `MVP2-Latihan` | 6.11 |
| `MVP2-Rekap` | 6.12 |
