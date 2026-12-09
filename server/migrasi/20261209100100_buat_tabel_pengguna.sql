-- Pemilik dan panitia. Masuk lewat email (tautan atau OTP), tanpa kata sandi.
-- Akun yang dihapus dianonimkan, bukan dihapus, supaya catatan tagihan tetap utuh.

-- migrate:up
CREATE TABLE pengguna (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email           citext NOT NULL UNIQUE,
  nama            varchar(80) NOT NULL,
  dibuat_pada     timestamptz NOT NULL DEFAULT now(),
  terakhir_masuk  timestamptz,
  dihapus_pada    timestamptz
);

-- migrate:down
DROP TABLE pengguna;
