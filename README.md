# Salam Natal

Ucapan Natal jemaat dari ponsel, tampil real-time di layar LED gereja.

- **`/kirim`**: jemaat menulis nama (maks. 40 karakter) dan ucapan (maks. 100 karakter) dari ponsel, bisa menambahkan **selfie (opsional)**, lalu bisa mengirim efek ke layar (Confetti, Hujan bintang, Lonceng, Kembang api, Lilin) berkali-kali, dengan jeda 3 detik antar efek.
- **`/wall`**: panggung 1920 × 1080 untuk layar LED. Ucapan tampil bergiliran sebagai tumpukan kartu; ucapan berfoto tampil sebagai polaroid di kartu. Efek tampil sebagai boneka kecil yang muncul dari bawah, miring dari samping, atau turun dari atas, beserta nama pengirimnya.
- **`/moderasi`**: halaman tim multimedia (memakai PIN) untuk memeriksa ucapan berfoto sebelum tampil, menyalakan **mode senyap** untuk menahan semua ucapan, serta mengatur apakah jemaat **boleh mengirim selfie**.

## Dokumentasi

Semua dokumentasi produk ada di folder [`mvp/`](mvp/README.md):

| Versi | Isi |
| --- | --- |
| [MVP 1.0 · Salam Natal](mvp/1.0/README.md) | Versi yang berjalan sekarang: alur selfie dan moderasi, penyaring kata kasar, mode senyap, izin selfie, event Socket.IO, REST, mode uji `/wall` |
| [MVP 2.0 · Layar Ucapan](mvp/2.0/PRD.md) | Rencana produk multi-event berbayar: PRD, [arsitektur](mvp/2.0/arsitektur.md), dan [desain database](mvp/2.0/database.md) |
| [Desain kanvas](mvp/design/README.md) | Sumber artboard untuk MVP 1 dan MVP 2 |

README ini hanya membahas cara memasang, menjalankan, dan mengonfigurasi MVP 1.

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
├── mvp/               Dokumentasi produk MVP 1.0 dan 2.0, serta sumber desain kanvas
├── Dockerfile         Image production
├── Dockerfile.dev     Image development
├── compose.yml        Menjalankan production
└── compose.dev.yml    Menjalankan development (hot reload)
```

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

