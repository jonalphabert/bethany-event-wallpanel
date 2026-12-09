-- Hitungan per 5 menit untuk grafik "Saat acara" dan sorotan rekap.
-- Dikumpulkan di Redis selama acara, lalu disalin worker ke sini tiap 5 menit.

-- migrate:up
CREATE TABLE statistik_event (
  event_id       uuid NOT NULL REFERENCES event(id) ON DELETE CASCADE,
  slot           timestamptz NOT NULL,                  -- dibulatkan ke bawah per 5 menit
  ucapan_masuk   integer NOT NULL DEFAULT 0,
  efek           jsonb NOT NULL DEFAULT '{}',           -- { "kelopak": 120, "confetti": 40 }
  ponsel_puncak  integer NOT NULL DEFAULT 0,
  PRIMARY KEY (event_id, slot)
);

-- migrate:down
DROP TABLE statistik_event;
