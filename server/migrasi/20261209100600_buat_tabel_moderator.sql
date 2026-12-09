-- Moderator bernama dengan PIN masing-masing (argon2id).
-- Masuk dengan kode event + PIN; sesi moderator disimpan di Redis.

-- migrate:up
CREATE TABLE moderator (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id          uuid NOT NULL REFERENCES event(id) ON DELETE CASCADE,
  nama              varchar(40) NOT NULL,
  pin_hash          text NOT NULL,
  boleh_moderasi    boolean NOT NULL DEFAULT true,
  boleh_mode_tenang boolean NOT NULL DEFAULT true,
  dibuat_oleh       uuid NOT NULL REFERENCES pengguna(id),
  dibuat_pada       timestamptz NOT NULL DEFAULT now(),
  terakhir_aktif    timestamptz,
  dicabut_pada      timestamptz
);
-- Nama unik per event di antara moderator yang masih aktif
CREATE UNIQUE INDEX moderator_nama_unik ON moderator (event_id, lower(nama))
  WHERE dicabut_pada IS NULL;

-- migrate:down
DROP TABLE moderator;
