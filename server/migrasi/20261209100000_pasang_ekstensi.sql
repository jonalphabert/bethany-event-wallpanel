-- Ekstensi yang dipakai skema:
-- citext   : email dan kode event yang tidak membedakan huruf besar kecil
-- pgcrypto : gen_random_uuid() untuk kunci utama

-- migrate:up
CREATE EXTENSION IF NOT EXISTS citext;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- migrate:down
DROP EXTENSION IF EXISTS pgcrypto;
DROP EXTENSION IF EXISTS citext;
