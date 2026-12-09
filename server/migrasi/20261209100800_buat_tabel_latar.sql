-- Latar unggahan. event_id NULL berarti latar masuk pustaka organisasi (P1).
-- Worker memotong gambar ke 1920 x 1080 WebP dan membuang EXIF; status_tugas
-- melacak prosesnya (enum ini juga dipakai tabel ekspor).

-- migrate:up
CREATE TYPE status_tugas AS ENUM ('antre', 'proses', 'siap', 'gagal');

CREATE TABLE latar (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id              uuid REFERENCES event(id) ON DELETE CASCADE,
  pengguna_id           uuid NOT NULL REFERENCES pengguna(id) ON DELETE CASCADE,
  kunci_berkas          text NOT NULL UNIQUE,            -- latar/{eventId}/{id}.webp
  lebar                 integer NOT NULL,
  tinggi                integer NOT NULL,
  potong                jsonb,                           -- { x, y, lebar, tinggi } dalam piksel sumber
  hak_dikonfirmasi_pada timestamptz NOT NULL,            -- "Saya berhak memakai gambar ini"
  status                status_tugas NOT NULL DEFAULT 'antre',
  dibuat_pada           timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX latar_event_idx ON latar (event_id);

-- migrate:down
DROP TABLE latar;
DROP TYPE status_tugas;
