# Salam Natal

Ucapan Natal jemaat dari ponsel, tampil real-time di layar LED gereja.

- **`/kirim`**: jemaat menulis nama (maks. 40 karakter) dan ucapan (maks. 100 karakter) dari ponsel, lalu bisa mengirim efek ke layar (Confetti, Hujan bintang, Lonceng, Kembang api, Lilin) berkali-kali, dengan jeda 3 detik antar efek.
- **`/wall`**: panggung 1920 × 1080 untuk layar LED. Ucapan tampil bergiliran sebagai tumpukan kartu, dan efek tampil sebagai boneka kecil di sisi kiri atau kanan layar beserta nama pengirimnya.

Desain lengkapnya ada di [`design/`](design/README.md).

## Teknologi

| Bagian | Teknologi |
| --- | --- |
| Server | Node.js 22, Express, Socket.IO |
| Client | React 18, Vite, React Router |
| Container | Docker (development dengan hot reload, production multi-stage) |

```
.
├── server/            Express + Socket.IO (API, real-time, penyimpanan JSON)
├── client/            React + Vite (halaman /kirim dan /wall)
├── design/            Sumber desain kanvas
├── Dockerfile         Image production
├── Dockerfile.dev     Image development
├── compose.yml        Menjalankan production
└── compose.dev.yml    Menjalankan development (hot reload)
```

## Development dengan Docker (hot reload)

```bash
docker compose -f compose.dev.yml up --build
```

- Client (Vite): http://localhost:5173/kirim dan http://localhost:5173/wall
- Server (Express): http://localhost:3000/api/health

Folder `client/` dan `server/` di-mount ke container:

- Mengubah file di `client/src` langsung memperbarui browser lewat Vite HMR, tanpa reload.
- Mengubah file di `server/src` membuat Node memulai ulang server (`node --watch`).
- Vite meneruskan `/socket.io` dan `/api` ke service `server`, jadi client cukup terhubung ke origin yang sama.

Di Docker Desktop (macOS/Windows), kalau HMR tidak bereaksi saat file berubah, nyalakan polling:

```bash
VITE_USE_POLLING=true docker compose -f compose.dev.yml up
```

Kalau menambah dependency baru, build ulang image-nya:

```bash
docker compose -f compose.dev.yml up --build --renew-anon-volumes
```

## Production dengan Docker

```bash
docker compose up -d --build
```

Buka `http://<alamat-server>:3000/kirim` di ponsel jemaat dan `http://<alamat-server>:3000/wall` di PC layar LED (mode layar penuh, F11).

- Satu container: Express menyajikan hasil build React sekaligus Socket.IO.
- Berjalan sebagai user non-root dan punya healthcheck di `/api/health`.
- Ucapan disimpan di volume `ucapan-data` (`/app/data/ucapan.json`), jadi tidak hilang saat container dibuat ulang.
- Port bisa diganti: `PORT=8080 docker compose up -d`.

Untuk dipakai di jaringan gereja, pasang reverse proxy dengan HTTPS (misalnya Caddy atau Nginx) di depan port 3000. Pastikan reverse proxy meneruskan koneksi WebSocket.

## Tanpa Docker

```bash
npm install
npm run dev     # server :3000 + Vite :5173
npm run build   # build client ke client/dist
NODE_ENV=production npm start   # Express menyajikan client/dist di :3000
```

## Konfigurasi (environment variable server)

| Variabel | Bawaan | Keterangan |
| --- | --- | --- |
| `PORT` | `3000` | Port HTTP |
| `DATA_FILE` | `server/data/ucapan.json` | File penyimpanan ucapan. Kosongkan (`DATA_FILE=`) untuk menyimpan di memori saja |
| `SEND_COOLDOWN_MS` | `5000` | Jeda minimal antar kiriman dari satu ponsel |
| `EFFECT_TOKEN_TTL_MS` | `600000` | Masa berlaku token efek (10 menit). Selama berlaku, token bisa dipakai berkali-kali |
| `EFFECT_COOLDOWN_MS` | `3000` | Jeda minimal antar efek dari satu ucapan, berlaku untuk semua jenis efek |
| `CORS_ORIGIN` | `http://localhost:5173` | Origin Socket.IO saat development |

## Event Socket.IO

| Arah | Event | Data |
| --- | --- | --- |
| Ponsel → server | `ucapan:kirim` | `{ nama, ucapan }` → ack `{ ok, id, nomor, token, cooldownMs }` atau `{ ok: false, error }` |
| Ponsel → server | `efek:kirim` | `{ token, tipe }` → ack `{ ok, cooldownMs }`, atau `{ ok: false, retryInMs }` saat masih jeda, atau `{ ok: false, expired: true }` bila token habis |
| Wall → server | `wall:gabung` | ack `{ ok, ucapan: [...] }` (seluruh koleksi) |
| Server → wall | `ucapan:baru` | `{ id, nama, ucapan, createdAt }` |
| Server → wall | `efek` | `{ type, name }` |

REST: `GET /api/health`, `GET /api/ucapan`.

## Mode uji `/wall`

- `/wall?demo=1`: memutar ucapan dan efek contoh tanpa server.
- `/wall?debug=1`: menampilkan fase kartu, jumlah antrean, dan efek di pojok bawah.

## Catatan

- Belum ada moderasi: ucapan langsung tampil di layar. Untuk acara besar, pertimbangkan halaman moderasi bagi tim multimedia.
- Penyimpanan berupa satu file JSON. Ini cukup untuk satu acara, tetapi untuk banyak acara atau banyak server, pindahkan ke database.
