-- Skema PostgreSQL 16 untuk MVP 2.0 · Layar Ucapan
-- Penjelasan setiap tabel ada di database.md.
-- Konvensi: nama tabel dan kolom dalam bahasa Indonesia, snake_case, tunggal.
-- Waktu selalu timestamptz (UTC). Uang dalam rupiah, bilangan bulat.

CREATE EXTENSION IF NOT EXISTS citext;
CREATE EXTENSION IF NOT EXISTS pgcrypto; -- gen_random_uuid()

-- ---------------------------------------------------------------------------
-- Enum
-- ---------------------------------------------------------------------------

CREATE TYPE status_event AS ENUM ('draf', 'terjadwal', 'langsung', 'selesai', 'arsip');
CREATE TYPE paket AS ENUM ('uji_coba', 'per_event', 'organisasi');
CREATE TYPE peran_event AS ENUM ('pemilik', 'panitia');
CREATE TYPE status_ucapan AS ENUM ('menunggu', 'tampil', 'disembunyikan');
CREATE TYPE keputusan AS ENUM ('tampil', 'teks', 'sembunyi');
CREATE TYPE alasan_sembunyi AS ENUM ('moderator', 'kata_kasar', 'permintaan_tamu');
CREATE TYPE jenis_pelaku AS ENUM ('pemilik', 'panitia', 'moderator', 'sistem');
CREATE TYPE aksi_moderasi AS ENUM (
  'tampil', 'teks', 'sembunyi', 'batalkan', 'pulihkan', 'turun_otomatis',
  'senyap_aktif', 'senyap_mati', 'tenang_aktif', 'tenang_mati',
  'selfie_aktif', 'selfie_mati'
);
CREATE TYPE status_pesanan AS ENUM ('menunggu', 'lunas', 'gagal', 'kedaluwarsa', 'dikembalikan');
CREATE TYPE produk AS ENUM ('per_event', 'organisasi_bulanan');
CREATE TYPE jenis_ekspor AS ENUM (
  'poster_a4', 'poster_a5', 'kartu_meja', 'story', 'slide',
  'buku_ucapan', 'foto_zip', 'daftar_xlsx'
);
CREATE TYPE status_tugas AS ENUM ('antre', 'proses', 'siap', 'gagal');

-- ---------------------------------------------------------------------------
-- Akun
-- ---------------------------------------------------------------------------

CREATE TABLE pengguna (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email           citext NOT NULL UNIQUE,
  nama            varchar(80) NOT NULL,
  dibuat_pada     timestamptz NOT NULL DEFAULT now(),
  terakhir_masuk  timestamptz,
  dihapus_pada    timestamptz
);

-- Sesi pemilik dan panitia. Token asli hanya ada di cookie; di sini hanya hash-nya.
CREATE TABLE sesi (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pengguna_id      uuid NOT NULL REFERENCES pengguna(id) ON DELETE CASCADE,
  token_hash       bytea NOT NULL UNIQUE,
  agen_pengguna    varchar(300),
  dibuat_pada      timestamptz NOT NULL DEFAULT now(),
  terakhir_aktif   timestamptz NOT NULL DEFAULT now(),
  kedaluwarsa_pada timestamptz NOT NULL,
  dicabut_pada     timestamptz
);
CREATE INDEX sesi_pengguna_idx ON sesi (pengguna_id) WHERE dicabut_pada IS NULL;

-- ---------------------------------------------------------------------------
-- Event
-- ---------------------------------------------------------------------------

CREATE TABLE event (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pemilik_id            uuid NOT NULL REFERENCES pengguna(id),
  kode                  citext NOT NULL UNIQUE
                          CHECK (kode ~ '^[A-Za-z0-9]{4,12}$'),
  nama                  varchar(80) NOT NULL,
  jenis                 varchar(20) NOT NULL,          -- natal, lebaran, pernikahan, ... (lihat tema di kode)
  status                status_event NOT NULL DEFAULT 'draf',
  zona_waktu            varchar(40) NOT NULL DEFAULT 'Asia/Jakarta',
  mulai_pada            timestamptz,
  langsung_pada         timestamptz,                    -- pertama kali Langsung (kuota terpakai)
  selesai_pada          timestamptz,
  arsip_sampai          timestamptz,                    -- setelah ini data dihapus

  paket                 paket NOT NULL DEFAULT 'uji_coba',
  berlaku_sampai        timestamptz,                    -- Per Event: langsung_pada + 3 hari

  tampilan              jsonb NOT NULL DEFAULT '{}',    -- yang sedang tampil di layar
  tampilan_draf         jsonb,                          -- belum diterapkan (F-TAMPIL-07)
  versi_tampilan        integer NOT NULL DEFAULT 1,     -- naik setiap tampilan diterapkan
  fitur                 jsonb NOT NULL DEFAULT '{}',

  -- Sakelar yang diubah moderator saat acara
  mode_senyap           boolean NOT NULL DEFAULT false,
  selfie_aktif          boolean NOT NULL DEFAULT true,
  mode_tenang_sampai    timestamptz,                    -- NULL = tidak aktif; 'infinity' = manual

  kunci_layar_hash      bytea NOT NULL,
  versi_kunci_layar     integer NOT NULL DEFAULT 1,     -- naik saat dibuat ulang, memutus layar lama

  nomor_terakhir        integer NOT NULL DEFAULT 0,     -- penomoran ucapan per event
  dibuat_pada           timestamptz NOT NULL DEFAULT now(),
  diubah_pada           timestamptz NOT NULL DEFAULT now(),
  dihapus_pada          timestamptz
);
CREATE INDEX event_pemilik_idx ON event (pemilik_id) WHERE dihapus_pada IS NULL;
CREATE INDEX event_jadwal_idx ON event (status, mulai_pada) WHERE status IN ('terjadwal', 'langsung', 'selesai');

-- Pemilik dan panitia. Pemilik juga dicatat di sini supaya otorisasi cukup membaca satu tabel.
CREATE TABLE event_anggota (
  event_id      uuid NOT NULL REFERENCES event(id) ON DELETE CASCADE,
  pengguna_id   uuid NOT NULL REFERENCES pengguna(id) ON DELETE CASCADE,
  peran         peran_event NOT NULL,
  diundang_oleh uuid REFERENCES pengguna(id),
  bergabung_pada timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (event_id, pengguna_id)
);
CREATE INDEX event_anggota_pengguna_idx ON event_anggota (pengguna_id);
-- Tepat satu pemilik per event
CREATE UNIQUE INDEX event_satu_pemilik ON event_anggota (event_id) WHERE peran = 'pemilik';

CREATE TABLE undangan (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id         uuid NOT NULL REFERENCES event(id) ON DELETE CASCADE,
  email            citext NOT NULL,
  token_hash       bytea NOT NULL UNIQUE,
  diundang_oleh    uuid NOT NULL REFERENCES pengguna(id),
  dibuat_pada      timestamptz NOT NULL DEFAULT now(),
  kedaluwarsa_pada timestamptz NOT NULL,
  diterima_pada    timestamptz,
  dibatalkan_pada  timestamptz
);
-- Hanya satu undangan aktif per email per event
CREATE UNIQUE INDEX undangan_aktif ON undangan (event_id, email)
  WHERE diterima_pada IS NULL AND dibatalkan_pada IS NULL;

CREATE TABLE moderator (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id          uuid NOT NULL REFERENCES event(id) ON DELETE CASCADE,
  nama              varchar(40) NOT NULL,
  pin_hash          text NOT NULL,                     -- argon2id
  boleh_moderasi    boolean NOT NULL DEFAULT true,
  boleh_mode_tenang boolean NOT NULL DEFAULT true,
  dibuat_oleh       uuid NOT NULL REFERENCES pengguna(id),
  dibuat_pada       timestamptz NOT NULL DEFAULT now(),
  terakhir_aktif    timestamptz,
  dicabut_pada      timestamptz
);
CREATE UNIQUE INDEX moderator_nama_unik ON moderator (event_id, lower(nama)) WHERE dicabut_pada IS NULL;

CREATE TABLE layar (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id       uuid NOT NULL REFERENCES event(id) ON DELETE CASCADE,
  nama           varchar(40) NOT NULL,                 -- "Layar utama aula", bisa diubah
  token_hash     bytea NOT NULL UNIQUE,
  versi_kunci    integer NOT NULL,                     -- harus sama dengan event.versi_kunci_layar
  agen_pengguna  varchar(300),
  resolusi       varchar(20),
  dibuat_pada    timestamptz NOT NULL DEFAULT now(),
  dicabut_pada   timestamptz
);
CREATE INDEX layar_event_idx ON layar (event_id) WHERE dicabut_pada IS NULL;

-- Latar unggahan. event_id NULL + pengguna_id = pustaka latar organisasi (P1).
CREATE TABLE latar (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id             uuid REFERENCES event(id) ON DELETE CASCADE,
  pengguna_id          uuid NOT NULL REFERENCES pengguna(id) ON DELETE CASCADE,
  kunci_berkas         text NOT NULL UNIQUE,           -- latar/{eventId}/{id}.webp
  lebar                integer NOT NULL,
  tinggi               integer NOT NULL,
  potong               jsonb,                          -- { x, y, lebar, tinggi } dalam piksel sumber
  hak_dikonfirmasi_pada timestamptz NOT NULL,
  status               status_tugas NOT NULL DEFAULT 'antre',
  dibuat_pada          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX latar_event_idx ON latar (event_id);

-- ---------------------------------------------------------------------------
-- Ucapan dan moderasi
-- ---------------------------------------------------------------------------

CREATE TABLE foto (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id       uuid NOT NULL REFERENCES event(id) ON DELETE CASCADE,
  sha256         bytea NOT NULL,
  kunci_berkas   text NOT NULL UNIQUE,                 -- foto/{eventId}/{sha256}.webp
  ukuran_byte    integer NOT NULL,
  dibuat_pada    timestamptz NOT NULL DEFAULT now(),
  dipakai_pada   timestamptz,                          -- NULL = yatim, dihapus setelah 1 jam
  hapus_setelah  timestamptz,                          -- diisi saat moderator membuang foto (+10 menit)
  UNIQUE (event_id, sha256)
);
CREATE INDEX foto_bersihkan_idx ON foto (dibuat_pada) WHERE dipakai_pada IS NULL;
CREATE INDEX foto_hapus_idx ON foto (hapus_setelah) WHERE hapus_setelah IS NOT NULL;

CREATE TABLE ucapan (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id         uuid NOT NULL REFERENCES event(id) ON DELETE CASCADE,
  nomor            integer NOT NULL,                   -- urutan masuk per event (1, 2, 3, ...)
  nama             varchar(40) NOT NULL,               -- yang ditampilkan (sudah disamarkan bila perlu)
  nama_asli        varchar(40),                        -- diisi hanya bila nama disamarkan
  isi              varchar(140) NOT NULL,              -- batas sebenarnya dari event.fitur (60–140)
  foto_id          uuid REFERENCES foto(id) ON DELETE SET NULL,
  foto_dibuang     boolean NOT NULL DEFAULT false,     -- keputusan "Tanpa foto"
  status           status_ucapan NOT NULL,
  ditahan          boolean NOT NULL DEFAULT false,     -- menunggu karena mode senyap (bukan karena foto)
  alasan_sembunyi  alasan_sembunyi,
  kata_terdeteksi  jsonb,                              -- { kolom, kata } dari penyaring kata kasar
  keputusan        keputusan,
  diputuskan_oleh_moderator uuid REFERENCES moderator(id),
  diputuskan_oleh_pengguna  uuid REFERENCES pengguna(id),
  diputuskan_pada  timestamptz,
  kunci_hash       bytea NOT NULL,                     -- kunci pemantau milik ponsel pengirim
  perangkat_id     uuid,
  ip_hmac          bytea,
  dibuat_pada      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (event_id, nomor),
  CHECK (status <> 'disembunyikan' OR alasan_sembunyi IS NOT NULL),
  CHECK (diputuskan_oleh_moderator IS NULL OR diputuskan_oleh_pengguna IS NULL)
);
-- Koleksi layar: ucapan tampil sesuai urutan
CREATE INDEX ucapan_tampil_idx ON ucapan (event_id, nomor) WHERE status = 'tampil';
-- Antrean moderasi: yang terlama lebih dulu
CREATE INDEX ucapan_menunggu_idx ON ucapan (event_id, dibuat_pada) WHERE status = 'menunggu';
CREATE INDEX ucapan_sembunyi_idx ON ucapan (event_id, diputuskan_pada DESC) WHERE status = 'disembunyikan';

-- Riwayat yang tidak bisa diubah: keputusan moderasi dan sakelar saat acara.
CREATE TABLE riwayat_moderasi (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  event_id     uuid NOT NULL REFERENCES event(id) ON DELETE CASCADE,
  ucapan_id    uuid REFERENCES ucapan(id) ON DELETE SET NULL,
  aksi         aksi_moderasi NOT NULL,
  pelaku_jenis jenis_pelaku NOT NULL,
  pelaku_id    uuid,                                   -- moderator.id atau pengguna.id; NULL untuk sistem
  pelaku_nama  varchar(80) NOT NULL,                   -- disalin supaya riwayat tetap terbaca bila moderator dicabut
  detail       jsonb,                                  -- misalnya { "durasiMenit": 20 }
  dibuat_pada  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX riwayat_event_idx ON riwayat_moderasi (event_id, dibuat_pada DESC);

-- Statistik per 5 menit untuk grafik "Saat acara" dan sorotan rekap. Disalin dari Redis oleh worker.
CREATE TABLE statistik_event (
  event_id        uuid NOT NULL REFERENCES event(id) ON DELETE CASCADE,
  slot            timestamptz NOT NULL,                -- dibulatkan ke bawah per 5 menit
  ucapan_masuk    integer NOT NULL DEFAULT 0,
  efek            jsonb NOT NULL DEFAULT '{}',         -- { "kelopak": 120, "confetti": 40 }
  ponsel_puncak   integer NOT NULL DEFAULT 0,
  PRIMARY KEY (event_id, slot)
);

-- ---------------------------------------------------------------------------
-- Ekspor (file cetak dan rekap)
-- ---------------------------------------------------------------------------

CREATE TABLE ekspor (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id         uuid NOT NULL REFERENCES event(id) ON DELETE CASCADE,
  jenis            jenis_ekspor NOT NULL,
  opsi             jsonb NOT NULL DEFAULT '{}',        -- { "bleed": true } atau { "urutan": "waktu", "foto": true }
  versi_tampilan   integer NOT NULL,                   -- lebih kecil dari event.versi_tampilan = "versi lama"
  status           status_tugas NOT NULL DEFAULT 'antre',
  kunci_berkas     text,
  ukuran_byte      bigint,
  galat            text,
  diminta_oleh     uuid NOT NULL REFERENCES pengguna(id),
  dibuat_pada      timestamptz NOT NULL DEFAULT now(),
  selesai_pada     timestamptz
);
CREATE INDEX ekspor_event_idx ON ekspor (event_id, jenis, dibuat_pada DESC);

-- Tautan galeri baca-saja untuk keluarga (P1)
CREATE TABLE galeri (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id         uuid NOT NULL REFERENCES event(id) ON DELETE CASCADE,
  token_hash       bytea NOT NULL UNIQUE,
  dibuat_oleh      uuid NOT NULL REFERENCES pengguna(id),
  dibuat_pada      timestamptz NOT NULL DEFAULT now(),
  dicabut_pada     timestamptz
);

-- ---------------------------------------------------------------------------
-- Tagihan
-- ---------------------------------------------------------------------------

CREATE TABLE pesanan (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pengguna_id      uuid NOT NULL REFERENCES pengguna(id),
  produk           produk NOT NULL,
  jumlah           integer NOT NULL DEFAULT 1 CHECK (jumlah > 0),
  total_rp         integer NOT NULL CHECK (total_rp >= 0),
  status           status_pesanan NOT NULL DEFAULT 'menunggu',
  gerbang          varchar(20) NOT NULL,               -- midtrans | xendit
  ref_gerbang      varchar(100) UNIQUE,
  metode           varchar(30),                        -- qris, va_bca, gopay, ...
  dibuat_pada      timestamptz NOT NULL DEFAULT now(),
  dibayar_pada     timestamptz,
  kedaluwarsa_pada timestamptz
);
CREATE INDEX pesanan_pengguna_idx ON pesanan (pengguna_id, dibuat_pada DESC);

-- Setiap notifikasi dari gateway disimpan apa adanya; pemrosesan harus idempoten.
CREATE TABLE webhook_pembayaran (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  gerbang       varchar(20) NOT NULL,
  ref_gerbang   varchar(100) NOT NULL,
  status_mentah varchar(40) NOT NULL,
  muatan        jsonb NOT NULL,
  diterima_pada timestamptz NOT NULL DEFAULT now(),
  diproses_pada timestamptz,
  UNIQUE (gerbang, ref_gerbang, status_mentah)
);

-- Kredit Per Event. Satu baris = satu event yang bisa ditingkatkan.
CREATE TABLE kredit_event (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pengguna_id     uuid NOT NULL REFERENCES pengguna(id),
  pesanan_id      uuid NOT NULL REFERENCES pesanan(id),
  event_id        uuid UNIQUE REFERENCES event(id) ON DELETE SET NULL,
  dipakai_pada    timestamptz,                         -- NULL = belum dipakai (event_id bisa NULL lagi bila event dihapus)
  dibuat_pada     timestamptz NOT NULL DEFAULT now(),
  CHECK (event_id IS NULL OR dipakai_pada IS NOT NULL)
);
CREATE INDEX kredit_tersedia_idx ON kredit_event (pengguna_id) WHERE dipakai_pada IS NULL;

CREATE TABLE langganan (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pengguna_id     uuid NOT NULL REFERENCES pengguna(id),
  pesanan_id      uuid NOT NULL REFERENCES pesanan(id),
  mulai_pada      timestamptz NOT NULL,
  berakhir_pada   timestamptz NOT NULL,
  dibatalkan_pada timestamptz,
  CHECK (berakhir_pada > mulai_pada)
);
CREATE INDEX langganan_aktif_idx ON langganan (pengguna_id, berakhir_pada);
