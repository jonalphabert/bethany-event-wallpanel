-- Pemilik dan panitia per event. Pemilik juga dicatat di sini
-- supaya otorisasi cukup membaca satu tabel.

-- migrate:up
CREATE TYPE peran_event AS ENUM ('pemilik', 'panitia');

CREATE TABLE event_anggota (
  event_id        uuid NOT NULL REFERENCES event(id) ON DELETE CASCADE,
  pengguna_id     uuid NOT NULL REFERENCES pengguna(id) ON DELETE CASCADE,
  peran           peran_event NOT NULL,
  diundang_oleh   uuid REFERENCES pengguna(id),
  bergabung_pada  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (event_id, pengguna_id)
);
CREATE INDEX event_anggota_pengguna_idx ON event_anggota (pengguna_id);
-- Tepat satu pemilik per event
CREATE UNIQUE INDEX event_satu_pemilik ON event_anggota (event_id) WHERE peran = 'pemilik';

-- migrate:down
DROP TABLE event_anggota;
DROP TYPE peran_event;
