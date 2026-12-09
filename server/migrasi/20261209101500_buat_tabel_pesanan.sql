-- Satu transaksi pembayaran. Status hanya berubah dari webhook gateway yang terverifikasi.
-- Merujuk pengguna tanpa CASCADE: catatan tagihan disimpan 10 tahun untuk keperluan pajak.

-- migrate:up
CREATE TYPE produk AS ENUM ('per_event', 'organisasi_bulanan');
CREATE TYPE status_pesanan AS ENUM ('menunggu', 'lunas', 'gagal', 'kedaluwarsa', 'dikembalikan');

CREATE TABLE pesanan (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pengguna_id      uuid NOT NULL REFERENCES pengguna(id),
  produk           produk NOT NULL,
  jumlah           integer NOT NULL DEFAULT 1 CHECK (jumlah > 0),
  total_rp         integer NOT NULL CHECK (total_rp >= 0),
  status           status_pesanan NOT NULL DEFAULT 'menunggu',
  gerbang          varchar(20) NOT NULL,                -- midtrans | xendit
  ref_gerbang      varchar(100) UNIQUE,
  metode           varchar(30),                         -- qris, va_bca, gopay, ...
  dibuat_pada      timestamptz NOT NULL DEFAULT now(),
  dibayar_pada     timestamptz,
  kedaluwarsa_pada timestamptz
);
CREATE INDEX pesanan_pengguna_idx ON pesanan (pengguna_id, dibuat_pada DESC);

-- migrate:down
DROP TABLE pesanan;
DROP TYPE status_pesanan;
DROP TYPE produk;
