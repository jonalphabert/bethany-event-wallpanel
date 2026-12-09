-- Sesi masuk dasbor untuk pemilik dan panitia.
-- Token asli hanya ada di cookie (httpOnly); di sini hanya hash-nya.

-- migrate:up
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

-- migrate:down
DROP TABLE sesi;
