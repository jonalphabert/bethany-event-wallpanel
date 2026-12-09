-- Semua notifikasi dari payment gateway, disimpan apa adanya.
-- Unik per (gerbang, ref_gerbang, status_mentah) supaya notifikasi ganda tidak diproses dua kali.

-- migrate:up
CREATE TABLE webhook_pembayaran (
  id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  gerbang        varchar(20) NOT NULL,
  ref_gerbang    varchar(100) NOT NULL,
  status_mentah  varchar(40) NOT NULL,
  muatan         jsonb NOT NULL,
  diterima_pada  timestamptz NOT NULL DEFAULT now(),
  diproses_pada  timestamptz,
  UNIQUE (gerbang, ref_gerbang, status_mentah)
);

-- migrate:down
DROP TABLE webhook_pembayaran;
