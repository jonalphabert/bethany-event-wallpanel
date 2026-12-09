-- Tautan galeri baca-saja untuk keluarga (P1). Berlaku selama masa arsip event.

-- migrate:up
CREATE TABLE galeri (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id      uuid NOT NULL REFERENCES event(id) ON DELETE CASCADE,
  token_hash    bytea NOT NULL UNIQUE,
  dibuat_oleh   uuid NOT NULL REFERENCES pengguna(id),
  dibuat_pada   timestamptz NOT NULL DEFAULT now(),
  dicabut_pada  timestamptz
);

-- migrate:down
DROP TABLE galeri;
