# MVP 1.0 · Salam Natal

Status: **berjalan** (kode di branch `master`). Dipakai untuk ibadah Natal Gereja Bethany 2026: satu event, satu layar LED, satu PIN moderasi.

Dokumen ini menjelaskan perilaku produk MVP 1 dan kontrak teknisnya (event Socket.IO dan REST). Cara memasang, menjalankan, dan mengonfigurasi server ada di [README utama](../../README.md).

## Isi MVP 1

| Halaman | Untuk | Isi |
| --- | --- | --- |
| `/kirim` | Jemaat (ponsel, tanpa login) | Nama maks. 40 karakter, ucapan maks. 100 karakter, selfie opsional, lalu "Ramaikan layar" dengan 5 efek (Confetti, Hujan bintang, Lonceng, Kembang api, Lilin) |
| `/wall` | PC layar LED, 1920 × 1080 | Tumpukan kartu bergiliran, kartu berfoto berupa polaroid, boneka efek dengan nama pengirim |
| `/moderasi` | Tim multimedia (PIN) | Antrean ucapan berfoto, mode senyap, izin selfie, riwayat, ucapan disembunyikan |

Batasan yang sengaja diterima di MVP 1 (dan dijawab oleh [MVP 2.0](../2.0/PRD.md)):

- Satu instalasi = satu acara. Warna, efek, dan teks Natal tertanam di kode.
- Satu PIN moderasi bersama, tanpa nama moderator di riwayat.
- Penyimpanan berupa satu file JSON dan folder foto di satu server.
- Tidak ada akun, pembayaran, atau rekap setelah acara.

Desain kanvas MVP 1 ada di halaman pertama kanvas: lihat [`../design/`](../design/README.md).

## Alur selfie dan moderasi

1. Jemaat memilih foto (kamera depan atau galeri). Foto dipotong persegi dan dikompres di ponsel (720 px, WebP ±60 KB), lalu langsung diunggah di latar belakang ke `POST /api/foto` sambil jemaat menulis.
2. Server memproses ulang foto dengan sharp: 512 px persegi, WebP, orientasi kamera diikuti, EXIF dan lokasi GPS dibuang. Nama file = SHA-256 isinya.
3. Ucapan dikirim dengan `fotoId`. **Ucapan tanpa foto langsung tampil di wall; ucapan berfoto masuk antrean `/moderasi`.**
4. Tim multimedia memilih **Tampilkan dengan foto**, **Tanpa foto** (ucapan tampil, foto dibuang), atau **Sembunyikan**.
   - Bagian **Disembunyikan** memuat *semua* ucapan yang disembunyikan (manual maupun otomatis karena kata kasar), tanpa batas, dan masing-masing bisa langsung ditampilkan. Selfie masih bisa ikut ditampilkan selama 10 menit setelah disembunyikan.
   - Bagian **Sudah ditampilkan** memuat 8 keputusan terbaru; **Lihat semua** membuka daftar lengkapnya. **Batalkan** menarik ucapan dari wall dan mengembalikannya ke antrean.
   - Pengirim yang ucapannya akhirnya disetujui mendapat token efek baru bila tokennya sudah dicabut atau habis.
5. Ponsel pengirim langsung dikabari keputusannya. Tombol efek tetap tersedia selama menunggu.

### Penyaring kata kasar

Nama dan isi ucapan diperiksa terpisah di server sebelum disimpan:

- **Nama mengandung kata kasar** → nama diganti `Seseorang` (atur lewat `NAMA_PENGGANTI`). Ucapan tetap diproses seperti biasa, dan efek muncul di wall dengan nama pengganti. Nama asli hanya terlihat di `/moderasi`.
- **Ucapan mengandung kata kasar** → ucapan **langsung diturunkan**: tidak pernah tampil di wall, dan ponsel pengirim melihat pesan bahwa ucapannya tidak ditampilkan karena mengandung kata yang kurang pantas. Pengirim **tetap bisa mengirim efek** (dengan nama yang sudah bersih), kecuali ucapan dikirim saat mode senyap aktif.

- Ucapan yang diturunkan muncul di bagian **Disembunyikan** di `/moderasi` dengan label **Diturunkan otomatis**, beserta isi ucapan dan kata yang terdeteksi. Bila ternyata salah tangkap, tekan **Tampilkan** dan ucapan langsung muncul di wall.
- Penyamaran yang tetap terdeteksi: huruf diulang (`anjiiing`), angka dan simbol (`k0nt0l`, `4nj1n9`, `$hit`, `@su`, `p|_|ki`), sensor bintang (`f*ck`, `k*nt*l`), dieja dengan spasi atau tanda baca (`k o n t o l`, `a.n.j.i.n.g`, `kon-tol`), huruf beraksen (`ànjíng`), huruf Kiril/Yunani yang mirip, huruf lebar penuh atau matematis (`ｋｏｎｔｏｌ`, `𝐤𝐨𝐧𝐭𝐨𝐥`), huruf emoji (`🅰🅽🅹🅸🅽🅶`), dan karakter tak terlihat (zero-width).
- Kata pendek yang juga menjadi bagian kata wajar (misalnya `tai` di "pantai", `asu` di "masuk") hanya dicocokkan sebagai kata utuh, supaya ucapan wajar tidak ikut turun. Gabungan antarkata juga harus pas di batas kata, jadi "dan jingle" tidak dianggap kata kasar.
- Daftar bawaan ada di `server/src/kataKasar/daftar.js`. Kata yang sering dipakai wajar di acara Natal (misalnya "babi" untuk babi panggang) sengaja tidak dimasukkan.
- Tambah kata lewat `BADWORDS_FILE` (satu kata per baris, `#` untuk komentar): `kata` dicocokkan sebagai kata utuh, `*kata*` dicocokkan di mana pun di dalam kata. Kecualikan kata yang salah tangkap (misalnya nama jemaat) lewat `BADWORDS_ALLOW=kata1,kata2`. Keduanya dibaca saat server dimulai.
- Uji penyaring: `npm test --workspace server`.

### Mode senyap

Di `/moderasi` ada sakelar **Mode senyap**. Saat aktif, **semua** ucapan baru (termasuk yang tanpa foto) ditahan di antrean dan baru tampil di wall setelah disetujui tim multimedia.

- Ucapan tanpa foto yang ditahan cukup dipilih **Tampilkan** atau **Sembunyikan**.
- Selama ditahan, ucapan tanpa foto belum bisa mengirim efek, supaya nama pengirim tidak muncul di layar sebelum disetujui.
- Mematikan mode senyap tidak otomatis menampilkan ucapan yang sudah ditahan; ucapan itu tetap menunggu keputusan.
- Status mode senyap disimpan di `pengaturan.json` (di samping file data), jadi tetap berlaku setelah server dimulai ulang.

### Izin selfie

Di `/moderasi` ada sakelar **Selfie jemaat** (bawaan: **Diizinkan**). Matikan bila tim multimedia tidak ingin menerima foto, misalnya saat antrean terlalu ramai untuk diperiksa.

- Saat dinonaktifkan, pilihan selfie langsung hilang dari `/kirim` di semua ponsel yang sedang terbuka, tanpa perlu memuat ulang halaman.
- Foto yang sudah dipilih tetapi belum dikirim dilepas, dan jemaat diberi tahu bahwa ucapannya tetap bisa dikirim tanpa foto.
- Server ikut menolak: `POST /api/foto` membalas `403`, dan `ucapan:kirim` yang membawa `fotoId` ditolak dengan `selfieNonaktif: true`.
- Ucapan berfoto yang sudah masuk antrean sebelum selfie dinonaktifkan tetap menunggu keputusan di `/moderasi`.
- Bisa digabung dengan mode senyap. Status izin selfie juga disimpan di `pengaturan.json`, jadi tetap berlaku setelah server dimulai ulang.

Supaya wall tidak bolak-balik meminta gambar:

- `/foto/<hash>.webp` dikirim dengan `Cache-Control: public, max-age=31536000, immutable`, jadi tiap foto hanya diunduh sekali.
- Wall mengunduh dan men-decode foto begitu ucapan datang, sebelum kartunya mendapat giliran.

Pembersihan otomatis (saat server mulai dan tiap 5 menit):

- Foto yang diunggah tetapi tidak pernah dikirim bersama ucapan dihapus setelah 1 jam.
- Foto yang dibuang moderator disimpan 10 menit (agar keputusan bisa dibatalkan), lalu dihapus.

Setelah acara selesai, hapus folder foto (`/app/data/foto` di volume `ucapan-data`) bila foto jemaat tidak perlu disimpan.


## Event Socket.IO

| Arah | Event | Data |
| --- | --- | --- |
| Ponsel → server | `ucapan:kirim` | `{ nama, ucapan, fotoId? }` → ack `{ ok, id, kunci, nomor, menunggu, token, cooldownMs }`, dengan `nama` dan `namaDisamarkan` (nama diganti karena kata kasar); bila ucapan diturunkan karena kata kasar ack berisi `otomatis: true` dan `efekDitahan` (efek ditahan karena mode senyap), atau `{ ok: false, fotoGagal: true }` bila foto tidak ditemukan, atau `{ ok: false, error }` |
| Ponsel → server | `ucapan:pantau` | `{ id, kunci }` → ack `{ ok, status }` (dipakai setelah tersambung ulang). `kunci` berasal dari ack `ucapan:kirim`, supaya hanya ponsel pengirim yang bisa memantau |
| Server → ponsel | `ucapan:status` | `{ id, status, token?, cooldownMs? }` (`token` baru bila ucapan disetujui setelah tokennya dicabut atau habis), status: `menunggu`, `tampil`, `teks`, `sembunyi`, `otomatis` (diturunkan karena kata kasar) |
| Ponsel → server | `efek:kirim` | `{ token, tipe }` → ack `{ ok, cooldownMs }`, atau `{ ok: false, retryInMs }` saat masih jeda, atau `{ ok: false, expired: true }` bila token habis atau ucapan disembunyikan |
| Wall → server | `wall:gabung` | ack `{ ok, ucapan: [...] }` (ucapan yang sudah tampil) |
| Server → wall | `ucapan:baru` | `{ id, nama, ucapan, foto, createdAt }`, `foto` berupa URL atau `null` |
| Server → wall | `ucapan:hapus` | `{ id }` (keputusan moderasi dibatalkan) |
| Server → wall | `efek` | `{ type, name }` |
| Moderasi → server | `moderasi:gabung` | `{ pin }` → ack `{ ok, menunggu, riwayat, jumlah }`. Dikunci 5 menit setelah 5 PIN salah |
| Moderasi → server | `moderasi:putuskan` | `{ id, keputusan }`, keputusan: `tampil`, `teks`, `sembunyi` |
| Moderasi → server | `moderasi:batalkan` | `{ id }` |
| Moderasi → server | `moderasi:pulihkan` | `{ id, keputusan }`, keputusan: `tampil` atau `teks`. Menampilkan ucapan yang disembunyikan langsung ke wall |
| Moderasi → server | `moderasi:riwayat` | ack `{ ok, riwayat }`: semua ucapan yang sudah disetujui tim multimedia |
| Moderasi → server | `moderasi:keluar` | mencabut akses moderator dari koneksi ini |
| Server → moderasi | `moderasi:status` | `{ silent, menunggu, riwayat, jumlahRiwayat, disembunyikan, jumlah }` setiap ada perubahan. `riwayat` = 8 ucapan terbaru yang disetujui, `disembunyikan` = semua ucapan yang disembunyikan. Item memuat `otomatis`, `kataKasar: { kolom, kata }` (kata kasar di ucapan), dan `namaDisamarkan: { asli, kata }` (nama yang diganti) |

REST:

- `GET /api/health`
- `GET /api/ucapan` (hanya ucapan yang sudah tampil)
- `POST /api/foto` (badan request: gambar mentah) → `{ ok, fotoId, url }`
- `GET /foto/<hash>.webp`

## Mode uji `/wall`

- `/wall?demo=1`: memutar ucapan (termasuk satu kartu berfoto) dan efek contoh tanpa server.
- `/wall?debug=1`: menampilkan fase kartu, jumlah antrean, dan efek di pojok bawah.
- `/wall?arah=bawah`, `miring`, atau `atas`: semua boneka efek muncul dari satu arah, untuk mengecek tampilannya. Bisa digabung, misalnya `/wall?demo=1&arah=atas`.

## Catatan

- Penyimpanan berupa satu file JSON dan folder foto. Ini cukup untuk satu acara, tetapi untuk banyak acara atau banyak server, pindahkan ke database dan object storage (misalnya S3 atau Cloudflare R2).
- Ucapan tanpa foto tidak dimoderasi manual (kecuali mode senyap), tetapi tetap melewati penyaring kata kasar. Bila perlu, alur moderasi bisa diperluas ke semua ucapan.
