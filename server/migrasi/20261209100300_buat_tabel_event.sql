-- Satu acara. Tema bawaan didefinisikan di kode; di sini hanya pilihan dan pengaturannya.
-- Sakelar saat acara (mode senyap, selfie, mode tenang) dipisah dari jsonb fitur
-- supaya perubahan cepat oleh moderator tidak menimpa pengaturan lain.

-- migrate:up
CREATE TYPE status_event AS ENUM ('draf', 'terjadwal', 'langsung', 'selesai', 'arsip');
CREATE TYPE paket AS ENUM ('uji_coba', 'per_event', 'organisasi');

CREATE TABLE event (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pemilik_id            uuid NOT NULL REFERENCES pengguna(id),
  kode                  citext NOT NULL UNIQUE CHECK (kode ~ '^[A-Za-z0-9]{4,12}$'),
  nama                  varchar(80) NOT NULL,
  jenis                 varchar(20) NOT NULL,          -- natal, lebaran, pernikahan, ...
  status                status_event NOT NULL DEFAULT 'draf',
  zona_waktu            varchar(40) NOT NULL DEFAULT 'Asia/Jakarta',
  mulai_pada            timestamptz,
  langsung_pada         timestamptz,                    -- pertama kali Langsung (kuota terpakai)
  selesai_pada          timestamptz,
  arsip_sampai          timestamptz,                    -- setelah ini data dihapus

  paket                 paket NOT NULL DEFAULT 'uji_coba',
  berlaku_sampai        timestamptz,                    -- Per Event: langsung_pada + 3 hari

  tampilan              jsonb NOT NULL DEFAULT '{}',    -- yang sedang tampil di layar
  tampilan_draf         jsonb,                          -- belum diterapkan
  versi_tampilan        integer NOT NULL DEFAULT 1,     -- naik setiap tampilan diterapkan
  fitur                 jsonb NOT NULL DEFAULT '{}',

  mode_senyap           boolean NOT NULL DEFAULT false,
  selfie_aktif          boolean NOT NULL DEFAULT true,
  mode_tenang_sampai    timestamptz,                    -- NULL = tidak aktif; 'infinity' = manual

  kunci_layar_hash      bytea NOT NULL,
  versi_kunci_layar     integer NOT NULL DEFAULT 1,     -- naik saat kunci dibuat ulang, memutus layar lama

  nomor_terakhir        integer NOT NULL DEFAULT 0,     -- penomoran ucapan per event
  dibuat_pada           timestamptz NOT NULL DEFAULT now(),
  diubah_pada           timestamptz NOT NULL DEFAULT now(),
  dihapus_pada          timestamptz
);
CREATE INDEX event_pemilik_idx ON event (pemilik_id) WHERE dihapus_pada IS NULL;
CREATE INDEX event_jadwal_idx ON event (status, mulai_pada)
  WHERE status IN ('terjadwal', 'langsung', 'selesai');

-- migrate:down
DROP TABLE event;
DROP TYPE paket;
DROP TYPE status_event;
