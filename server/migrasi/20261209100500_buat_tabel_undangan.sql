-- Undangan panitia lewat email. Berlaku 7 hari, bisa dibatalkan.

-- migrate:up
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

-- migrate:down
DROP TABLE undangan;
