-- File cetak (poster, kartu meja, story, slide) dan rekap (buku ucapan, ZIP foto, XLSX).
-- versi_tampilan lebih kecil dari event.versi_tampilan berarti file perlu dibuat ulang ("versi lama").

-- migrate:up
CREATE TYPE jenis_ekspor AS ENUM (
  'poster_a4', 'poster_a5', 'kartu_meja', 'story', 'slide',
  'buku_ucapan', 'foto_zip', 'daftar_xlsx'
);

CREATE TABLE ekspor (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id        uuid NOT NULL REFERENCES event(id) ON DELETE CASCADE,
  jenis           jenis_ekspor NOT NULL,
  opsi            jsonb NOT NULL DEFAULT '{}',          -- { "bleed": true } atau { "urutan": "waktu", "foto": true }
  versi_tampilan  integer NOT NULL,
  status          status_tugas NOT NULL DEFAULT 'antre',
  kunci_berkas    text,
  ukuran_byte     bigint,
  galat           text,
  diminta_oleh    uuid NOT NULL REFERENCES pengguna(id),
  dibuat_pada     timestamptz NOT NULL DEFAULT now(),
  selesai_pada    timestamptz
);
CREATE INDEX ekspor_event_idx ON ekspor (event_id, jenis, dibuat_pada DESC);

-- migrate:down
DROP TABLE ekspor;
DROP TYPE jenis_ekspor;
