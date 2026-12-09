# Desain database MVP 2.0

Bagian dari [PRD MVP 2.0](PRD.md). DDL ada di folder migrasi [`server/migrasi/`](../../server/migrasi/README.md), satu berkas per tabel, dan sudah diuji di PostgreSQL 16 (naik, turun, lalu naik lagi).

## 1. Pilihan penyimpanan

| Penyimpanan | Untuk | Alasan |
| --- | --- | --- |
| **PostgreSQL 16** | Semua data yang harus awet: akun, event, ucapan, moderasi, tagihan | Relasional dengan transaksi, `jsonb` untuk pengaturan yang bentuknya sering berubah, partial index untuk antrean |
| **Redis 7** | Data sementara dan koordinasi: sesi moderator, token efek, jeda, rate limit, status layar, mode latihan, antrean tugas | Cepat, punya TTL, dan dibutuhkan juga oleh adapter Socket.IO dan BullMQ |
| **Object storage** (S3 / R2) | Foto, latar, file cetak, rekap | Murah, bisa disajikan lewat CDN, tidak membebani database |

Konvensi: nama tabel dan kolom dalam bahasa Indonesia, `snake_case`, bentuk tunggal. Semua waktu `timestamptz` (UTC). Kunci utama `uuid`, kecuali tabel log yang memakai `bigint` berurutan. Token dan PIN tidak pernah disimpan mentah, hanya hash-nya.

## 2. Diagram relasi

```mermaid
erDiagram
  pengguna ||--o{ sesi : ""
  pengguna ||--o{ event : "memiliki"
  pengguna ||--o{ event_anggota : ""
  event ||--o{ event_anggota : "pemilik & panitia"
  event ||--o{ undangan : ""
  event ||--o{ moderator : ""
  event ||--o{ layar : ""
  event ||--o{ latar : ""
  event ||--o{ foto : ""
  event ||--o{ ucapan : ""
  foto |o--o{ ucapan : ""
  moderator |o--o{ ucapan : "memutuskan"
  event ||--o{ riwayat_moderasi : ""
  ucapan |o--o{ riwayat_moderasi : ""
  event ||--o{ statistik_event : ""
  event ||--o{ ekspor : ""
  event ||--o{ galeri : ""
  pengguna ||--o{ pesanan : ""
  pesanan ||--o{ kredit_event : ""
  kredit_event |o--o| event : "dipakai untuk"
  pesanan ||--o| langganan : ""
  pengguna ||--o{ langganan : ""
```

## 3. Tabel

### Akun

| Tabel | Isi | Catatan |
| --- | --- | --- |
| `pengguna` | Pemilik dan panitia | `email` bertipe `citext` (tidak membedakan huruf besar kecil). Tanpa kata sandi |
| `sesi` | Sesi masuk di dasbor | Hanya `token_hash`. Dicabut dengan mengisi `dicabut_pada` |

Tautan masuk dan OTP berumur 15 menit, jadi disimpan di Redis, bukan di tabel.

### Event

| Tabel | Isi | Catatan |
| --- | --- | --- |
| `event` | Satu acara | Lihat penjelasan kolom di bawah |
| `event_anggota` | Pemilik dan panitia per event | Pemilik juga dicatat di sini supaya otorisasi cukup membaca satu tabel. Partial unique index menjamin tepat satu pemilik |
| `undangan` | Undangan panitia lewat email | Satu undangan aktif per email per event |
| `moderator` | Moderator bernama dengan PIN | `pin_hash` argon2id. Nama unik per event (tidak membedakan huruf besar kecil) di antara moderator yang masih aktif |
| `layar` | Perangkat yang sudah memasukkan kunci layar | `versi_kunci` harus sama dengan `event.versi_kunci_layar`. Membuat ulang kunci layar menaikkan versi, jadi semua layar lama otomatis ditolak |
| `latar` | Latar unggahan | `event_id` kosong berarti masuk pustaka latar organisasi (P1). `hak_dikonfirmasi_pada` wajib diisi |

Kolom penting di `event`:

| Kolom | Arti |
| --- | --- |
| `kode` | Kode event di URL (`/k/NATAL26`). 4–12 huruf dan angka, unik tanpa membedakan huruf besar kecil |
| `jenis` | Jenis acara (`natal`, `pernikahan`, …). Tema bawaan didefinisikan di kode, bukan di database |
| `status`, `mulai_pada`, `langsung_pada`, `selesai_pada`, `arsip_sampai` | Siklus hidup. `langsung_pada` diisi sekali saat pertama kali Langsung, sekaligus menandai kuota terpakai |
| `paket`, `berlaku_sampai` | Paket yang berlaku untuk event ini |
| `tampilan`, `tampilan_draf`, `versi_tampilan` | Pengaturan tampilan yang sedang tampil, draf yang belum diterapkan, dan nomor versinya (dipakai untuk menandai file cetak "versi lama") |
| `fitur` | Pengaturan fitur event |
| `mode_senyap`, `selfie_aktif`, `mode_tenang_sampai` | Sakelar yang diubah moderator saat acara, dipisah dari `fitur` supaya perubahan cepat tidak menimpa pengaturan lain. `mode_tenang_sampai = 'infinity'` berarti mode tenang manual |
| `nomor_terakhir` | Penghitung nomor ucapan per event |

### Ucapan dan moderasi

| Tabel | Isi | Catatan |
| --- | --- | --- |
| `foto` | Foto selfie | Satu baris per foto unik per event (`sha256`). `dipakai_pada` kosong = yatim, dihapus setelah 1 jam. `hapus_setelah` diisi saat moderator membuang foto (10 menit, supaya bisa dibatalkan) |
| `ucapan` | Ucapan tamu | Lihat di bawah |
| `riwayat_moderasi` | Log semua keputusan dan sakelar | Hanya ditambah, tidak pernah diubah. `pelaku_nama` disalin supaya riwayat tetap terbaca walau moderator sudah dicabut |
| `statistik_event` | Hitungan per 5 menit | Disalin dari Redis oleh worker. Dipakai grafik "Saat acara" dan sorotan rekap |

Kolom `ucapan` memetakan perilaku MVP 1 satu per satu:

| MVP 1 (`ucapan.json`) | MVP 2 (`ucapan`) |
| --- | --- |
| `status`: `tampil` / `menunggu` / `disembunyikan` | `status` (enum yang sama) |
| `keputusan`: `tampil` / `teks` / `sembunyi` | `keputusan` |
| `ditahan` (mode senyap) | `ditahan` |
| `otomatis` + `kataKasar` | `alasan_sembunyi = 'kata_kasar'` + `kata_terdeteksi` |
| `namaDisamarkan.asli` | `nama_asli` |
| `foto` + `fotoDibuang` | `foto_id` + `foto_dibuang` |
| `kunci` | `kunci_hash` |
| (tidak ada) | `diputuskan_oleh_moderator` / `diputuskan_oleh_pengguna` |

Tiga partial index melayani tiga daftar yang paling sering dibaca: koleksi layar (`status = 'tampil'`, urut `nomor`), antrean moderasi (`status = 'menunggu'`, yang terlama dulu), dan daftar disembunyikan.

### Ekspor dan galeri

| Tabel | Isi | Catatan |
| --- | --- | --- |
| `ekspor` | File cetak dan rekap yang diminta | `versi_tampilan` lebih kecil dari `event.versi_tampilan` berarti file perlu dibuat ulang ("versi lama") |
| `galeri` | Tautan galeri keluarga (P1) | Hanya `token_hash` |

### Tagihan

| Tabel | Isi | Catatan |
| --- | --- | --- |
| `pesanan` | Satu transaksi pembayaran | Status hanya berubah dari webhook yang terverifikasi |
| `webhook_pembayaran` | Semua notifikasi gateway, apa adanya | Unik per `(gerbang, ref_gerbang, status_mentah)` supaya notifikasi ganda tidak diproses dua kali |
| `kredit_event` | Satu kuota Per Event | `dipakai_pada` kosong = belum dipakai. `event_id` unik, jadi satu event tidak bisa memakai dua kredit |
| `langganan` | Paket Organisasi bulanan | Aktif bila `now()` di antara `mulai_pada` dan `berakhir_pada` dan tidak dibatalkan |

Pemakaian kredit dilakukan dalam satu transaksi saat event pertama kali Langsung:

```sql
UPDATE kredit_event SET event_id = $1, dipakai_pada = now()
WHERE id = (
  SELECT id FROM kredit_event
  WHERE pengguna_id = $2 AND dipakai_pada IS NULL
  ORDER BY dibuat_pada
  LIMIT 1
  FOR UPDATE SKIP LOCKED
)
RETURNING id;
```

## 4. Isi kolom `jsonb`

Bentuknya divalidasi dengan Zod di server, bukan di database, supaya pengaturan baru bisa ditambah tanpa migrasi. Setiap objek membawa `v` (versi bentuk) supaya data lama bisa diubah saat dibaca.

### `event.tampilan`

```json
{
  "v": 1,
  "tema": "pernikahan",
  "latar": { "jenis": "bawaan", "id": "pernikahan-titik" },
  "redup": 45,
  "kartu": "kertas",
  "animasi": "tumpuk",
  "efek": ["kelopak", "cincin", "merpati", "lampu", "confetti"],
  "teks": {
    "judul": "Raka & Sinta",
    "ajakan": "Kirim ucapanmu",
    "layarKosong": "Selamat berbahagia",
    "tenang": "Mari berdoa bersama"
  },
  "sisiEfek": "acak"
}
```

Untuk latar unggahan: `"latar": { "jenis": "unggah", "id": "<latar.id>" }`.

### `event.fitur`

```json
{
  "v": 1,
  "batas": { "nama": 40, "ucapan": 100 },
  "kataKasar": { "tambah": ["kata1"], "kecuali": ["nama jemaat"], "namaPengganti": "Seseorang" },
  "selfie": { "bawaan": true, "teksPersetujuan": "Fotomu tampil di layar setelah diperiksa panitia." },
  "senyapBawaan": false,
  "efek": { "aktif": true, "jedaMs": 3000, "tokenMs": 600000 },
  "tenang": { "durasiBawaanMenit": 20 }
}
```

`selfie.bawaan` dan `senyapBawaan` adalah nilai awal saat event menjadi Langsung. Selama acara, kolom `selfie_aktif` dan `mode_senyap` yang berlaku.

### `ucapan.kata_terdeteksi`

Sama dengan MVP 1: `{ "kolom": "ucapan", "kata": "..." }`.

## 5. Kunci Redis

| Kunci | Tipe | TTL | Isi |
| --- | --- | --- | --- |
| `masuk:{tokenHash}` | string | 15 menit | `penggunaId` atau email untuk tautan masuk dan OTP |
| `modsesi:{token}` | set | 12 jam | Daftar `moderator_id` dalam satu sesi moderator |
| `pin:gagal:{moderatorId}` / `pin:gagal:ip:{ipHmac}` | counter | 5 menit | Percobaan PIN salah |
| `efek:token:{token}` | hash | 10 menit | `eventId`, `ucapanId`, `nama` |
| `efek:jeda:{ucapanId}` | string | 3 detik | Penanda jeda efek (`SET … NX PX 3000`) |
| `kirim:jeda:{eventId}:{perangkatId}` | string | 5 detik | Jeda antar kiriman ucapan |
| `rl:{jenis}:{kunci}` | counter | sesuai jenis | Rate limit unggah foto, tautan masuk, dan lainnya |
| `layar:{eventId}` | hash | 1 jam | Per `layarId`: sinyal terakhir, ucapan tertinggal, resolusi |
| `tamu:{eventId}` | sorted set | 1 jam | `perangkatId` dengan skor waktu aktif terakhir |
| `statistik:{eventId}:{slot}` | hash | 1 jam | Hitungan ucapan dan efek per jenis, disalin worker ke `statistik_event` |
| `latihan:{eventId}` | hash | 2 jam | Sesi latihan: mulai, sisa ucapan, layar |
| `latihan:{eventId}:ucapan` | list | 2 jam | Ucapan latihan (maks. 30). Tidak pernah masuk PostgreSQL |
| `bull:*` | | | Antrean BullMQ |

Bila Redis hilang, akibatnya hanya sementara: moderator dan layar perlu masuk ulang, token efek yang sedang berjalan habis, dan sesi latihan berakhir. Tidak ada ucapan atau keputusan yang hilang.

## 6. Pola penulisan penting

**Menomori ucapan tanpa bentrok.** Nomor diambil dan ucapan disimpan dalam satu transaksi:

```sql
BEGIN;
UPDATE event SET nomor_terakhir = nomor_terakhir + 1
WHERE id = $1 AND status = 'langsung'
RETURNING nomor_terakhir;
INSERT INTO ucapan (event_id, nomor, ...) VALUES ($1, $nomor, ...);
COMMIT;
```

Baris `event` terkunci sebentar per ucapan. Pada 30 ucapan per detik per event ini masih jauh dari batas. Bila nanti menjadi hambatan, nomor bisa diambil dari `INCR` Redis lalu disimpan.

**Dua moderator memutuskan ucapan yang sama** (F-MOD-07). Keputusan hanya berlaku bila ucapan masih menunggu:

```sql
UPDATE ucapan
SET status = 'tampil', keputusan = 'tampil',
    diputuskan_oleh_moderator = $2, diputuskan_pada = now()
WHERE id = $1 AND event_id = $3 AND status = 'menunggu'
RETURNING id;
```

Bila tidak ada baris yang kembali, ucapan sudah diputuskan moderator lain dan moderator kedua diberi tahu.

**Isolasi event.** Setiap query ucapan, moderator, layar, dan foto selalu menyertakan `event_id`, seperti contoh di atas. Uji integrasi memastikan moderator event A tidak bisa membaca atau mengubah data event B.

## 7. Masa simpan dan penghapusan

| Data | Dihapus | Oleh |
| --- | --- | --- |
| Foto yatim | 1 jam setelah diunggah | Worker `foto.bersihkan` |
| Foto yang dibuang moderator | 10 menit setelah keputusan | Worker `foto.bersihkan` |
| Event uji coba yang tidak pernah Langsung | 90 hari setelah dibuat | Worker `event.jadwal` |
| Event selesai | Setelah `arsip_sampai` (Per Event 30 hari, Organisasi 1 tahun): baris event dihapus dengan `ON DELETE CASCADE` ke ucapan, foto, moderator, layar, riwayat, statistik, ekspor; berkas di object storage dihapus dulu | Worker `event.jadwal` |
| Sesi kedaluwarsa | 30 hari setelah kedaluwarsa | Worker harian |
| Pesanan, webhook, kredit, langganan | Disimpan 10 tahun untuk keperluan pajak, tidak ikut terhapus bersama event | |

Saat event dihapus, `kredit_event.event_id` otomatis menjadi `NULL` (`ON DELETE SET NULL`) sedangkan `dipakai_pada` tetap terisi, jadi kredit tidak bisa dipakai ulang dan catatan pembelian tetap utuh. Tabel `pesanan`, `kredit_event`, dan `langganan` merujuk ke `pengguna` tanpa `CASCADE`, jadi menghapus akun berarti menganonimkan baris `pengguna` (email diganti alamat acak `dihapus-{id}@invalid`, nama diganti "Akun dihapus", `dihapus_pada` diisi), bukan menghapusnya.

## 8. Migrasi data MVP 1

Skrip satu kali `server/scripts/impor-mvp1.ts`:

1. Membuat satu `pengguna` (pemilik), satu `event` berjenis `natal` dengan kode pilihan, status `selesai` atau `langsung`.
2. Membaca `pengaturan.json`: `silent` menjadi `event.mode_senyap`, `selfie` menjadi `event.selfie_aktif`.
3. Membaca `ucapan.json`: setiap item menjadi baris `ucapan` dengan `nomor` sesuai urutan, pemetaan kolom seperti di [bagian 3](#ucapan-dan-moderasi). Keputusan lama yang tidak punya nama moderator dicatat di `riwayat_moderasi` dengan `pelaku_nama = 'Tim multimedia (MVP 1)'`.
4. Mengunggah isi folder `foto/` ke `foto/{eventId}/{sha256}.webp` dan membuat baris `foto`. Nama file MVP 1 sudah berupa SHA-256, jadi tautan tetap konsisten.
5. Membuat satu moderator dari `MODERASI_PIN` lama supaya tim multimedia bisa langsung masuk.

Perubahan skema berikutnya ditulis sebagai berkas migrasi baru di [`server/migrasi/`](../../server/migrasi/README.md), mengikuti aturan di README folder itu.
