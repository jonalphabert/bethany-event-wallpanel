-- Riwayat keputusan moderasi dan sakelar saat acara. Hanya ditambah, tidak pernah diubah.
-- pelaku_nama disalin supaya riwayat tetap terbaca walau moderator sudah dicabut.

-- migrate:up
CREATE TYPE jenis_pelaku AS ENUM ('pemilik', 'panitia', 'moderator', 'sistem');
CREATE TYPE aksi_moderasi AS ENUM (
  'tampil', 'teks', 'sembunyi', 'batalkan', 'pulihkan', 'turun_otomatis',
  'senyap_aktif', 'senyap_mati', 'tenang_aktif', 'tenang_mati',
  'selfie_aktif', 'selfie_mati'
);

CREATE TABLE riwayat_moderasi (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  event_id      uuid NOT NULL REFERENCES event(id) ON DELETE CASCADE,
  ucapan_id     uuid REFERENCES ucapan(id) ON DELETE SET NULL,
  aksi          aksi_moderasi NOT NULL,
  pelaku_jenis  jenis_pelaku NOT NULL,
  pelaku_id     uuid,                                   -- moderator.id atau pengguna.id; NULL untuk sistem
  pelaku_nama   varchar(80) NOT NULL,
  detail        jsonb,                                  -- misalnya { "durasiMenit": 20 }
  dibuat_pada   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX riwayat_event_idx ON riwayat_moderasi (event_id, dibuat_pada DESC);

-- migrate:down
DROP TABLE riwayat_moderasi;
DROP TYPE aksi_moderasi;
DROP TYPE jenis_pelaku;
