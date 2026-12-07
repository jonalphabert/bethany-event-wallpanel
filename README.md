# Salam Natal

Ucapan Natal jemaat dari ponsel, tampil real-time di layar LED gereja.

- **`/kirim`**: jemaat menulis nama (maks. 40 karakter) dan ucapan (maks. 100 karakter) dari ponsel, bisa menambahkan **selfie (opsional)**, lalu bisa mengirim efek ke layar (Confetti, Hujan bintang, Lonceng, Kembang api, Lilin) berkali-kali, dengan jeda 3 detik antar efek.
- **`/wall`**: panggung 1920 × 1080 untuk layar LED. Ucapan tampil bergiliran sebagai tumpukan kartu; ucapan berfoto tampil sebagai polaroid di kartu. Efek tampil sebagai boneka kecil yang muncul dari bawah, miring dari samping, atau turun dari atas, beserta nama pengirimnya.
- **`/moderasi`**: halaman tim multimedia (memakai PIN) untuk memeriksa ucapan berfoto sebelum tampil, menyalakan **mode senyap** untuk menahan semua ucapan, serta mengatur apakah jemaat **boleh mengirim selfie**.

Desain lengkapnya ada di [`design/`](design/README.md).

## Teknologi

| Bagian | Teknologi |
| --- | --- |
| Server | Node.js 22, Express, Socket.IO, sharp (proses foto) |
| Client | React 18, Vite, React Router |
| Container | Docker (development dengan hot reload, production multi-stage) |

```
.
├── server/            Express + Socket.IO (API, real-time, moderasi, foto, penyimpanan JSON)
├── client/            React + Vite (halaman /kirim, /wall, /moderasi)
├── design/            Sumber desain kanvas
├── Dockerfile         Image production
├── Dockerfile.dev     Image development
├── compose.yml        Menjalankan production
└── compose.dev.yml    Menjalankan development (hot reload)
```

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

## Perintah singkat (Makefile)

Ketik `make` untuk melihat semua perintah. Yang paling sering dipakai:

| Perintah | Fungsi |
| --- | --- |
| `make install` | Pemasangan pertama: membuat `.env` dari `.env.example` (PIN moderasi acak bila kosong), build image, lalu menjalankan |
| `make update` | `git pull` dari `master`, cadangkan data ke `backups/` (lewati dengan `SKIP_BACKUP=1`), build ulang, jalankan ulang, lalu hapus image lama. Branch lain: `make update BRANCH=nama-branch` |
| `make restart` / `make stop` / `make down` | Mulai ulang / hentikan / hapus container (data tetap aman) |
| `make logs` / `make status` / `make pin` | Lihat log / status dan healthcheck / PIN moderasi |
| `make backup` / `make restore FILE=…` | Cadangkan / pulihkan ucapan dan foto (ke folder `backups/`) |
| `make dev` / `make dev-down` | Development dengan hot reload |
| `make test` | Uji server tanpa Docker |

`make destroy` menghapus volume data juga dan meminta konfirmasi lebih dulu.

## Development dengan Docker (hot reload)

```bash
docker compose -f compose.dev.yml up --build
```

- Client (Vite): http://localhost:5173/kirim, http://localhost:5173/wall, http://localhost:5173/moderasi
- Server (Express): http://localhost:3000/api/health
- PIN moderasi development: `1225` (ganti dengan `MODERASI_PIN=… docker compose -f compose.dev.yml up`)

Folder `client/` dan `server/` di-mount ke container:

- Mengubah file di `client/src` langsung memperbarui browser lewat Vite HMR, tanpa reload.
- Mengubah file di `server/src` membuat Node memulai ulang server (`node --watch`).
- Vite meneruskan `/socket.io`, `/api`, dan `/foto` ke service `server`, jadi client cukup terhubung ke origin yang sama.

Di Docker Desktop (macOS/Windows), kalau HMR tidak bereaksi saat file berubah, nyalakan polling:

```bash
VITE_USE_POLLING=true docker compose -f compose.dev.yml up
```

Kalau menambah dependency baru, build ulang image-nya:

```bash
docker compose -f compose.dev.yml up --build --renew-anon-volumes
```

## Production dengan Docker

Atur PIN moderasi, lalu jalankan:

```bash
MODERASI_PIN=ganti-dengan-pin-rahasia docker compose up -d --build
```

Atau simpan di file `.env` di samping `compose.yml`:

```
MODERASI_PIN=ganti-dengan-pin-rahasia
```

Buka `http://<alamat-server>:3000/kirim` di ponsel jemaat, `http://<alamat-server>:3000/wall` di PC layar LED (mode layar penuh, F11), dan `http://<alamat-server>:3000/moderasi` di laptop atau tablet tim multimedia.

- Satu container: Express menyajikan hasil build React sekaligus Socket.IO dan foto.
- Berjalan sebagai user non-root dan punya healthcheck di `/api/health`.
- Ucapan dan foto disimpan di volume `ucapan-data` (`/app/data/ucapan.json` dan `/app/data/foto/`), jadi tidak hilang saat container dibuat ulang.
- Bila `MODERASI_PIN` tidak diatur, server membuat PIN sementara dan menuliskannya di log (`docker compose logs app`). PIN ini berubah setiap container dimulai ulang.
- Port bisa diganti: `PORT=8080 docker compose up -d`.

Untuk dipakai di jaringan gereja, pasang reverse proxy dengan HTTPS (misalnya Caddy atau Nginx) di depan port 3000. Pastikan reverse proxy meneruskan koneksi WebSocket, mengizinkan unggahan sampai 8 MB, dan atur `TRUST_PROXY=1` agar batas unggahan per IP membaca alamat jemaat dengan benar.

## Tanpa Docker

```bash
npm install
npm run dev     # server :3000 + Vite :5173
npm run build   # build client ke client/dist
NODE_ENV=production MODERASI_PIN=… npm start   # Express menyajikan client/dist di :3000
```

## Konfigurasi (environment variable server)

| Variabel | Bawaan | Keterangan |
| --- | --- | --- |
| `PORT` | `3000` | Port HTTP |
| `DATA_FILE` | `server/data/ucapan.json` | File penyimpanan ucapan. Kosongkan (`DATA_FILE=`) untuk menyimpan di memori saja |
| `FOTO_DIR` | folder `foto` di samping `DATA_FILE` | Folder foto selfie |
| `MODERASI_PIN` | PIN sementara di log | PIN halaman `/moderasi` |
| `SEND_COOLDOWN_MS` | `5000` | Jeda minimal antar kiriman dari satu ponsel |
| `EFFECT_TOKEN_TTL_MS` | `600000` | Masa berlaku token efek (10 menit). Selama berlaku, token bisa dipakai berkali-kali |
| `EFFECT_COOLDOWN_MS` | `3000` | Jeda minimal antar efek dari satu ucapan, berlaku untuk semua jenis efek |
| `FOTO_MAX_BYTES` | `8388608` | Ukuran mentah maksimal satu unggahan foto (8 MB) |
| `FOTO_RATE_MAX` | `20` | Unggahan foto maksimal per alamat IP dalam 10 menit |
| `TRUST_PROXY` | kosong | Isi `1` bila server berada di balik reverse proxy |
| `BADWORDS_FILE` | kosong | File daftar kata kasar tambahan: `kata` (kata utuh) atau `*kata*` (di mana pun dalam kata), satu per baris |
| `BADWORDS_ALLOW` | kosong | Kata yang tidak boleh dianggap kasar, dipisah koma |
| `NAMA_PENGGANTI` | `Seseorang` | Nama yang ditampilkan bila nama pengirim mengandung kata kasar |
| `CORS_ORIGIN` | `http://localhost:5173` | Origin Socket.IO saat development |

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
