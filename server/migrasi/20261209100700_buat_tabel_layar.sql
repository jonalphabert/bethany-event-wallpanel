-- Perangkat yang sudah memasukkan kunci layar.
-- versi_kunci harus sama dengan event.versi_kunci_layar; membuat ulang kunci
-- layar menaikkan versi sehingga semua layar lama ditolak.
-- Status online/terputus disimpan di Redis, bukan di sini.

-- migrate:up
CREATE TABLE layar (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id       uuid NOT NULL REFERENCES event(id) ON DELETE CASCADE,
  nama           varchar(40) NOT NULL,
  token_hash     bytea NOT NULL UNIQUE,
  versi_kunci    integer NOT NULL,
  agen_pengguna  varchar(300),
  resolusi       varchar(20),
  dibuat_pada    timestamptz NOT NULL DEFAULT now(),
  dicabut_pada   timestamptz
);
CREATE INDEX layar_event_idx ON layar (event_id) WHERE dicabut_pada IS NULL;

-- migrate:down
DROP TABLE layar;
