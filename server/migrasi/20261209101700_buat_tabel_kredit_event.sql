-- Satu kredit = satu event yang bisa ditingkatkan ke paket Per Event.
-- Kredit terpakai saat event pertama kali Langsung (dipakai_pada diisi).
-- Bila event dihapus, event_id menjadi NULL tetapi dipakai_pada tetap terisi,
-- jadi kredit tidak bisa dipakai ulang.

-- migrate:up
CREATE TABLE kredit_event (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pengguna_id   uuid NOT NULL REFERENCES pengguna(id),
  pesanan_id    uuid NOT NULL REFERENCES pesanan(id),
  event_id      uuid UNIQUE REFERENCES event(id) ON DELETE SET NULL,
  dipakai_pada  timestamptz,                            -- NULL = belum dipakai
  dibuat_pada   timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT kredit_event_dipakai CHECK (event_id IS NULL OR dipakai_pada IS NOT NULL)
);
CREATE INDEX kredit_tersedia_idx ON kredit_event (pengguna_id) WHERE dipakai_pada IS NULL;

-- migrate:down
DROP TABLE kredit_event;
