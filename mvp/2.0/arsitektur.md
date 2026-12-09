# Arsitektur MVP 2.0

Bagian dari [PRD MVP 2.0](PRD.md). Skema data ada di [database.md](database.md).

## 1. Prinsip

1. **Modular monolith dulu, bukan microservice.** Tim kecil, satu repo, satu image. Batas modul dijaga di kode supaya bagian yang berat (realtime, worker) bisa dipisah menjadi proses sendiri tanpa menulis ulang.
2. **Satu sumber kebenaran per jenis data.** PostgreSQL untuk data yang harus awet, Redis untuk data sementara dan koordinasi realtime, object storage untuk berkas.
3. **Layar tidak boleh berhenti.** Server boleh gangguan sebentar, tetapi layar tetap memutar ucapan yang sudah ada dan mengejar setelah tersambung ulang.
4. **Semua data dibatasi per event.** Tidak ada query ucapan, moderator, atau layar tanpa `event_id`.
5. **Pakai ulang yang sudah terbukti di MVP 1**: penyaring kata kasar, pipeline foto sharp, siklus kartu, dan alur token efek.

## 2. Gambaran besar

```mermaid
flowchart LR
  subgraph Klien
    T["Ponsel tamu<br/>/k/KODE"]
    W["Layar<br/>/w/KODE"]
    M["Moderator<br/>/m"]
    D["Dasbor pemilik & panitia<br/>/dasbor, /event/…"]
  end

  CDN["CDN<br/>aset statis, foto, latar"]

  subgraph Server["Server aplikasi (Node.js 22, TypeScript)"]
    API["HTTP API<br/>Express"]
    RT["Realtime<br/>Socket.IO"]
  end

  WK["Worker<br/>BullMQ"]
  PG[("PostgreSQL 16")]
  RD[("Redis 7")]
  S3[("Object storage<br/>S3 / R2")]
  PAY["Payment gateway"]
  MAIL["Layanan email"]

  T & W & M & D -->|HTTPS| API
  T & W & M & D <-->|WebSocket| RT
  T & W & D -->|gambar| CDN
  CDN --> S3
  API --> PG
  API --> RD
  RT --> RD
  RT --> PG
  API -->|tugas| RD
  RD --> WK
  WK --> PG
  WK --> S3
  API --> MAIL
  PAY -->|webhook| API
```

| Komponen | Teknologi | Tugas |
| --- | --- | --- |
| Web app | React 18, Vite, React Router, TypeScript | Satu SPA dengan lima permukaan: tamu, layar, moderator, dasbor, studio. Bundle tamu dan layar dipisah (code splitting) supaya halaman tamu tetap ringan |
| HTTP API | Node.js 22, Express, Zod | Akun, event, tampilan, unggah, moderator, ekspor, tagihan, webhook |
| Realtime | Socket.IO + `@socket.io/redis-adapter` | Ucapan, efek, moderasi, sinyal layar |
| Worker | BullMQ di atas Redis | Proses gambar (sharp), buat PDF/PNG cetak, rekap, ZIP, pembersihan |
| PostgreSQL 16 | Kysely atau Drizzle untuk query, migrasi SQL di [`server/migrasi/`](../../server/migrasi/README.md) | Akun, event, ucapan, moderasi, tagihan |
| Redis 7 | | Sesi moderator, token efek, jeda, rate limit, status layar, mode latihan, antrean tugas, adapter Socket.IO |
| Object storage | S3-compatible (Cloudflare R2 disarankan, tanpa biaya egress) | Foto selfie, latar, file cetak, rekap |
| CDN | Cloudflare | Menyajikan aset statis dan gambar dengan cache panjang |
| Email | Penyedia transaksional (misalnya Resend atau Amazon SES) | Tautan masuk, OTP, undangan panitia, kuitansi |
| Payment gateway | Midtrans atau Xendit | QRIS, virtual account, e-wallet |

## 3. Modul di server

```
server/src/
├── modul/
│   ├── auth/          Tautan masuk, OTP, sesi pengguna, sesi moderator, sesi layar
│   ├── akun/          Profil pengguna, hapus akun
│   ├── event/         CRUD event, kode event, siklus hidup, penjadwal status
│   ├── tampilan/      Tema bawaan, validasi pengaturan tampilan, latar
│   ├── fitur/         Validasi pengaturan fitur, mode senyap, mode tenang, izin selfie
│   ├── ucapan/        Terima ucapan, penyaring kata kasar, antrean tampil
│   ├── moderasi/      Keputusan, riwayat, moderator dan PIN
│   ├── efek/          Token efek, jeda, siaran efek
│   ├── layar/         Kunci layar, sinyal, status layar
│   ├── tim/           Panitia dan undangan
│   ├── latihan/       Sesi latihan di Redis
│   ├── berkas/        Unggah, URL bertanda tangan, pembersihan
│   ├── ekspor/        File cetak dan rekap (memasukkan tugas ke worker)
│   └── tagihan/       Paket, kredit, pesanan, webhook
├── kataKasar/         Dipindah apa adanya dari MVP 1
├── db/                Koneksi dan repository per tabel (migrasi ada di server/migrasi/)
├── realtime/          Pendaftaran handler Socket.IO per modul
├── worker/            Entry point worker dan prosesor tugas
└── index.ts           Membaca ROLE lalu menjalankan api, realtime, worker, atau semuanya
```

Aturan antar modul: modul hanya memanggil modul lain lewat fungsi yang diekspor di `index.ts` modul itu, tidak mengakses tabel modul lain secara langsung.

Variabel `ROLE` menentukan apa yang dijalankan satu proses: `all` (bawaan, tahap awal), `api`, `realtime`, atau `worker`. Dengan begitu pemisahan proses di tahap 2 cukup lewat konfigurasi deploy.

## 4. Rute

| Rute | Siapa | Keterangan |
| --- | --- | --- |
| `/k/:kode` | Tamu | Formulir ucapan |
| `/w/:kode` | Layar | Panggung 1920 × 1080 |
| `/m` | Moderator | Masuk dengan kode + PIN, lalu `/m/:kode` |
| `/masuk` | Pemilik, panitia | Email, tautan masuk, OTP |
| `/dasbor` | Pemilik, panitia | Daftar event |
| `/event/:kode/tampilan`, `/fitur`, `/langsung`, `/bagikan`, `/tim`, `/rekap` | Pemilik, panitia | Halaman pengelolaan event |
| `/paket`, `/tagihan` | Pemilik | Paket dan pembayaran |
| `/galeri/:token` | Keluarga | Galeri baca-saja (P1) |

API HTTP berada di bawah `/api/v1`. Rute lama MVP 1 (`/kirim`, `/wall`, `/moderasi`) dialihkan ke event hasil migrasi.

## 5. Identitas dan otorisasi

Ada empat jenis identitas, masing-masing dengan cara masuk dan masa berlaku sendiri.

| Identitas | Cara masuk | Disimpan | Masa berlaku |
| --- | --- | --- | --- |
| Pengguna (pemilik, panitia) | Tautan masuk atau OTP via email | Tabel `sesi` (hash token), cookie `httpOnly`, `Secure`, `SameSite=Lax` | 30 hari, diperpanjang saat aktif |
| Moderator | Kode event + PIN 6 digit | Redis `modsesi:{token}` berisi daftar `moderator_id` | 12 jam |
| Layar | Kode event + kunci layar (sekali per perangkat) | Tabel `layar` (hash token) + `localStorage` perangkat | Sampai kunci layar dibuat ulang |
| Tamu | Tanpa login | `perangkat_id` acak di `localStorage`, `kunci` ucapan dari ack | Selama ucapan hidup |

Otorisasi pengguna dicek per permintaan dengan satu fungsi `bolehkan(pengguna, event, tindakan)` yang membaca peran dari `event_anggota`. Matriksnya sama dengan [PRD F-TIM-04](PRD.md#610-tim-dan-akses). Moderator dicek dengan izin di baris `moderator` (`boleh_moderasi`, `boleh_mode_tenang`).

Moderator multi-event: sesi moderator menyimpan daftar `moderator_id`. Memasukkan kode dan PIN event lain menambahkan `moderator_id` baru ke sesi yang sama, sehingga moderator bisa berpindah event tanpa keluar. Mencabut moderator menghapus id itu dari semua sesi dan memutus soketnya.

PIN dan kunci layar di-hash dengan argon2id. Percobaan PIN salah dihitung di Redis per moderator dan per IP: 5 kali salah mengunci 5 menit (sama dengan MVP 1).

## 6. Realtime

### Room Socket.IO

| Room | Anggota | Menerima |
| --- | --- | --- |
| `e:{eventId}:layar` | Semua layar event | `ucapan:baru`, `ucapan:hapus`, `efek`, `tampilan:ubah`, `tenang:ubah`, `layar:muat-ulang` |
| `e:{eventId}:mod` | Moderator, pemilik, panitia yang membuka moderasi | `moderasi:status` |
| `e:{eventId}:operator` | Pemilik dan panitia di halaman Saat acara | `status:ringkas` tiap 5 detik |
| `e:{eventId}:tamu` | Ponsel tamu yang membuka formulir | `fitur:ubah` (misalnya selfie dimatikan), `event:status` |
| `u:{ucapanId}` | Ponsel pengirim | `ucapan:status` |

Event Socket.IO MVP 1 ([daftar lengkap](../1.0/README.md#event-socketio)) dipertahankan namanya, dengan tambahan kode event saat bergabung: `wall:gabung { kode, tokenLayar }`, `moderasi:gabung { kode, pin }`, dan seterusnya.

### Alur ucapan

```mermaid
sequenceDiagram
  participant T as Ponsel tamu
  participant RT as Realtime
  participant R as Redis
  participant P as PostgreSQL
  participant L as Layar

  T->>RT: ucapan:kirim { nama, ucapan, fotoId? }
  RT->>R: rate limit (IP + perangkat) dan jeda kirim
  RT->>RT: validasi, penyaring kata kasar
  RT->>P: INSERT ucapan (status sesuai mode senyap / foto / kata kasar)
  RT->>R: simpan token efek (TTL 10 menit)
  RT-->>T: ack { ok, id, kunci, menunggu, token }
  alt langsung tampil
    RT->>L: ucapan:baru (room e:{id}:layar)
  else menunggu moderasi
    RT->>RT: moderasi:status ke room e:{id}:mod
  end
```

Ack baru dikirim setelah `INSERT` berhasil, jadi ucapan yang sudah di-ack pasti tersimpan.

### Efek

- Token efek disimpan di Redis `efek:token:{token}` → `{ eventId, ucapanId, nama }` dengan TTL 10 menit, bisa dipakai berulang.
- Jeda 3 detik dijaga dengan `SET efek:jeda:{ucapanId} 1 PX 3000 NX`. Gagal berarti masih jeda, dan server mengembalikan `retryInMs`.
- Jumlah efek per jenis ditambahkan ke `statistik:{eventId}:{slot5menit}` (hash Redis), lalu worker menyalinnya ke tabel `statistik_event` tiap 5 menit.
- Layar yang mengatur maksimal dua efek bersamaan dan antreannya, seperti di MVP 1.

### Status layar

- Layar mengirim `layar:sinyal { tertinggal, resolusi }` tiap 10 detik.
- Server menulis `HSET layar:{eventId} {layarId} {json}` dengan waktu sinyal terakhir, lalu `EXPIRE` 1 jam.
- Status dihitung saat dibaca: Online bila sinyal terakhir di bawah 10 detik, Lambat 10–30 detik, Terputus di atas 30 detik.
- Ponsel terhubung dihitung dengan sorted set `tamu:{eventId}` berisi `perangkat_id` dan waktu aktif terakhir. Yang aktif dalam 60 detik terakhir dihitung terhubung.

### Penskalaan realtime

- Tahap awal: satu proses Node menangani semua event.
- Tahap 2: beberapa proses realtime di belakang load balancer dengan **sticky session** (hash IP atau cookie), dihubungkan oleh adapter Redis. Room per event membuat siaran tetap ringan.
- Perkiraan kasar: satu proses Node menangani sekitar 5.000–10.000 soket idle. 50 event × 300 ponsel = 15.000 soket, jadi tahap 2 diperlukan sekitar 2–3 proses realtime.

## 7. Berkas dan gambar

| Jenis | Alur | Lokasi | Akses |
| --- | --- | --- | --- |
| Foto selfie | Ponsel mengompres ke 720 px WebP → `POST /api/v1/e/:kode/foto` → sharp 512 px, EXIF dibuang → simpan | `foto/{eventId}/{sha256}.webp` | Publik lewat CDN, nama berupa hash yang tidak bisa ditebak, `Cache-Control: immutable` |
| Latar | Unggah langsung ke storage dengan URL bertanda tangan → worker memotong ke 1920 × 1080 WebP dan membuang EXIF | `latar/{eventId}/{id}.webp` | Publik lewat CDN |
| File cetak | Worker merender template HTML tema dengan Chromium headless menjadi PDF dan PNG | `ekspor/{eventId}/{jenis}-{versi}.pdf` | URL bertanda tangan, berlaku 15 menit |
| Rekap | Worker membuat XLSX, ZIP (streaming), dan PDF buku ucapan | `rekap/{eventId}/…` | URL bertanda tangan, berlaku 15 menit |

Merender PDF dari HTML berarti tema cukup didefinisikan sekali (CSS dan data tema) lalu dipakai untuk layar, ponsel, poster, dan buku ucapan.

## 8. Tugas latar belakang (worker)

| Tugas | Pemicu | Catatan |
| --- | --- | --- |
| `gambar.latar` | Latar diunggah | Potong, kompres, buang EXIF |
| `ekspor.cetak` | Halaman Bagikan dibuka atau tema/kode berubah | Dibuat ulang bila `versi_tampilan` berubah |
| `rekap.buat` | Pengguna menekan Buat atau Unduh | ZIP dibuat streaming supaya memori tetap kecil |
| `event.jadwal` | Tiap menit | Terjadwal → Langsung, Langsung → Selesai, Selesai → Arsip, hapus setelah masa arsip |
| `foto.bersihkan` | Tiap 5 menit | Foto yatim lebih dari 1 jam dan foto yang dibuang moderator lebih dari 10 menit dihapus (sama dengan MVP 1) |
| `statistik.salin` | Tiap 5 menit | Hash Redis ke tabel `statistik_event` |
| `email.kirim` | Tautan masuk, undangan, kuitansi | Coba ulang dengan backoff |

## 9. Deploy

### Tahap 1: satu VPS (sampai sekitar 50 event bersamaan)

```mermaid
flowchart LR
  U["Internet"] --> CF["Cloudflare<br/>DNS, CDN, TLS"]
  CF --> C["Caddy<br/>reverse proxy"]
  subgraph VPS["VPS 4 vCPU / 8 GB (docker compose)"]
    C --> APP["app (ROLE=all)"]
    APP --> PG[("postgres")]
    APP --> RD[("redis")]
    WK["worker (ROLE=worker)"] --> PG
    WK --> RD
  end
  APP --> R2[("Cloudflare R2")]
  WK --> R2
```

- Satu `compose.yml`, mirip MVP 1, ditambah service `postgres`, `redis`, dan `worker`. `Makefile` MVP 1 (`make update`, `make backup`) diperluas.
- Cadangan: `pg_dump` harian ke R2, disimpan 14 hari. Redis tidak dicadangkan karena isinya bisa hilang tanpa merusak data utama.

### Tahap 2: saat beban naik

- PostgreSQL pindah ke layanan terkelola dengan point-in-time recovery.
- Redis terkelola.
- `ROLE=api` (2 instans), `ROLE=realtime` (2+ instans, sticky session), `ROLE=worker` (1+ instans) dari image yang sama.

### Kenapa belum microservice

Semua kebutuhan MVP 2 berbagi data yang sama (event dan ucapan). Memecahnya menjadi layanan terpisah menambah jaringan, deploy, dan konsistensi data yang harus diurus, tanpa manfaat nyata di skala ini. Pemisahan lewat `ROLE` memberi manfaat skala yang sama untuk bagian yang memang berat, yaitu realtime dan worker.

## 10. Keamanan dan privasi

- HTTPS di semua rute, HSTS, CSP ketat (tanpa skrip pihak ketiga di halaman tamu dan layar).
- Cookie sesi `httpOnly` + `SameSite=Lax`, ditambah token CSRF untuk permintaan yang mengubah data dari dasbor.
- Validasi semua masukan dengan Zod, di HTTP maupun Socket.IO.
- Rate limit di Redis: kirim ucapan (jeda 5 detik per perangkat, seperti MVP 1), unggah foto (20 per IP per 10 menit), PIN, tautan masuk (5 per email per jam).
- Isolasi tenant: setiap repository menerima `eventId` sebagai argumen wajib. Uji otomatis memastikan moderator event A tidak bisa membaca atau memutuskan ucapan event B. Row Level Security PostgreSQL menjadi lapisan kedua di tahap 2.
- Alamat IP disimpan sebagai HMAC-SHA256 dengan kunci rahasia server, hanya untuk rate limit dan penyelidikan penyalahgunaan.
- Penghapusan data sesuai masa arsip dijalankan oleh `event.jadwal`. Pemilik bisa menghapus satu ucapan atau foto kapan saja atas permintaan tamu.

## 11. Observabilitas

- Log terstruktur JSON (pino), satu `request_id` per permintaan, `event_id` di setiap baris log yang terkait event.
- Pelacakan galat dengan Sentry (atau sejenisnya), tanpa isi ucapan dan tanpa foto di laporan.
- Metrik utama: soket aktif per proses, latensi ucapan sampai layar, panjang antrean BullMQ, galat webhook pembayaran.
- Pemantauan uptime eksternal untuk `/api/health` dan satu event uji yang selalu Langsung.

## 12. Pengujian

| Jenis | Cakupan |
| --- | --- |
| Unit | Penyaring kata kasar (uji MVP 1 dibawa), validasi tampilan dan fitur, otorisasi `bolehkan()` |
| Integrasi | Repository terhadap PostgreSQL sungguhan (Testcontainers), alur ucapan sampai layar, isolasi tenant |
| End-to-end | Playwright: buat event → kirim ucapan dari ponsel → muncul di layar → moderasi |
| Beban | k6 atau Artillery: 1.000 ponsel dan 5 layar per event, 30 ucapan per detik, sebelum rilis publik |
