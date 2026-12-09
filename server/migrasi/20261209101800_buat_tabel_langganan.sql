-- Langganan paket Organisasi bulanan.
-- Aktif bila now() di antara mulai_pada dan berakhir_pada dan belum dibatalkan.

-- migrate:up
CREATE TABLE langganan (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pengguna_id      uuid NOT NULL REFERENCES pengguna(id),
  pesanan_id       uuid NOT NULL REFERENCES pesanan(id),
  mulai_pada       timestamptz NOT NULL,
  berakhir_pada    timestamptz NOT NULL,
  dibatalkan_pada  timestamptz,
  CONSTRAINT langganan_rentang CHECK (berakhir_pada > mulai_pada)
);
CREATE INDEX langganan_aktif_idx ON langganan (pengguna_id, berakhir_pada);

-- migrate:down
DROP TABLE langganan;
