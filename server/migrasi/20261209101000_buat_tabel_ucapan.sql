-- Ucapan tamu. Status dan keputusan sama dengan MVP 1:
--   status    : menunggu (berfoto atau ditahan mode senyap), tampil, disembunyikan
--   keputusan : tampil (dengan foto), teks (tanpa foto), sembunyi
-- Pemetaan lengkap dari ucapan.json MVP 1 ada di mvp/2.0/database.md.

-- migrate:up
CREATE TYPE status_ucapan AS ENUM ('menunggu', 'tampil', 'disembunyikan');
CREATE TYPE keputusan AS ENUM ('tampil', 'teks', 'sembunyi');
CREATE TYPE alasan_sembunyi AS ENUM ('moderator', 'kata_kasar', 'permintaan_tamu');

CREATE TABLE ucapan (
  id                        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id                  uuid NOT NULL REFERENCES event(id) ON DELETE CASCADE,
  nomor                     integer NOT NULL,           -- urutan masuk per event (1, 2, 3, ...)
  nama                      varchar(40) NOT NULL,       -- yang ditampilkan (sudah disamarkan bila perlu)
  nama_asli                 varchar(40),                -- diisi hanya bila nama disamarkan
  isi                       varchar(140) NOT NULL,      -- batas sebenarnya dari event.fitur (60-140)
  foto_id                   uuid REFERENCES foto(id) ON DELETE SET NULL,
  foto_dibuang              boolean NOT NULL DEFAULT false,
  status                    status_ucapan NOT NULL,
  ditahan                   boolean NOT NULL DEFAULT false, -- menunggu karena mode senyap, bukan karena foto
  alasan_sembunyi           alasan_sembunyi,
  kata_terdeteksi           jsonb,                      -- { kolom, kata } dari penyaring kata kasar
  keputusan                 keputusan,
  diputuskan_oleh_moderator uuid REFERENCES moderator(id),
  diputuskan_oleh_pengguna  uuid REFERENCES pengguna(id),
  diputuskan_pada           timestamptz,
  kunci_hash                bytea NOT NULL,             -- kunci pemantau milik ponsel pengirim
  perangkat_id              uuid,
  ip_hmac                   bytea,
  dibuat_pada               timestamptz NOT NULL DEFAULT now(),
  UNIQUE (event_id, nomor),
  CONSTRAINT ucapan_sembunyi_beralasan CHECK (status <> 'disembunyikan' OR alasan_sembunyi IS NOT NULL),
  CONSTRAINT ucapan_satu_pemutus CHECK (diputuskan_oleh_moderator IS NULL OR diputuskan_oleh_pengguna IS NULL)
);
-- Koleksi layar: ucapan tampil sesuai urutan
CREATE INDEX ucapan_tampil_idx ON ucapan (event_id, nomor) WHERE status = 'tampil';
-- Antrean moderasi: yang terlama lebih dulu
CREATE INDEX ucapan_menunggu_idx ON ucapan (event_id, dibuat_pada) WHERE status = 'menunggu';
-- Daftar disembunyikan: yang terbaru lebih dulu
CREATE INDEX ucapan_sembunyi_idx ON ucapan (event_id, diputuskan_pada DESC) WHERE status = 'disembunyikan';

-- migrate:down
DROP TABLE ucapan;
DROP TYPE alasan_sembunyi;
DROP TYPE keputusan;
DROP TYPE status_ucapan;
