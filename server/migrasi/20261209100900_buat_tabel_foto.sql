-- Foto selfie, satu baris per foto unik per event (SHA-256 isinya, seperti MVP 1).
-- dipakai_pada NULL  = foto yatim, dihapus worker setelah 1 jam.
-- hapus_setelah      = diisi saat moderator membuang foto (+10 menit, supaya bisa dibatalkan).

-- migrate:up
CREATE TABLE foto (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id       uuid NOT NULL REFERENCES event(id) ON DELETE CASCADE,
  sha256         bytea NOT NULL,
  kunci_berkas   text NOT NULL UNIQUE,                   -- foto/{eventId}/{sha256}.webp
  ukuran_byte    integer NOT NULL,
  dibuat_pada    timestamptz NOT NULL DEFAULT now(),
  dipakai_pada   timestamptz,
  hapus_setelah  timestamptz,
  UNIQUE (event_id, sha256)
);
CREATE INDEX foto_bersihkan_idx ON foto (dibuat_pada) WHERE dipakai_pada IS NULL;
CREATE INDEX foto_hapus_idx ON foto (hapus_setelah) WHERE hapus_setelah IS NOT NULL;

-- migrate:down
DROP TABLE foto;
