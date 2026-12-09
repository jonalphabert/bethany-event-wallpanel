#!/usr/bin/env bash
# Menguji semua migrasi: terapkan semua, batalkan semua (urutan terbalik), lalu terapkan lagi.
# Butuh psql dan DATABASE_URL ke database KOSONG khusus uji: skema public akan dihapus.
#
#   DATABASE_URL="postgres://postgres@localhost:5432/uji_migrasi" server/migrasi/uji.sh

set -euo pipefail

: "${DATABASE_URL:?Isi DATABASE_URL dengan database kosong khusus uji}"
cd "$(dirname "$0")"

psql_q() { psql "$DATABASE_URL" -X -q -v ON_ERROR_STOP=1 "$@"; }

bagian() { # bagian <up|down> <berkas>: cetak isi bagian migrate:up atau migrate:down
  awk -v mau="$1" '
    /^-- migrate:up/   { aktif = (mau == "up");   next }
    /^-- migrate:down/ { aktif = (mau == "down"); next }
    aktif
  ' "$2"
}

jalankan() { # jalankan <up|down> <berkas>
  local isi
  isi="$(bagian "$1" "$2")"
  if [ -z "${isi//[[:space:]]/}" ]; then
    echo "GAGAL: bagian $1 kosong di $2" >&2
    exit 1
  fi
  printf '%s\n' "$isi" | psql_q --single-transaction -f - >/dev/null || { echo "GAGAL: $1 $2" >&2; exit 1; }
}

hitung() { # jumlah tabel, tipe enum, dan ekstensi buatan migrasi di skema public
  psql_q -At -c "
    SELECT (SELECT count(*) FROM pg_tables WHERE schemaname = 'public')
      || ' tabel, ' ||
           (SELECT count(*) FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace
             WHERE n.nspname = 'public' AND t.typtype = 'e')
      || ' enum, ' ||
           (SELECT count(*) FROM pg_extension WHERE extname IN ('citext', 'pgcrypto'))
      || ' ekstensi'"
}

mapfile -t berkas < <(ls -1 [0-9]*_*.sql 2>/dev/null | sort)
[ "${#berkas[@]}" -gt 0 ] || { echo "Tidak ada berkas migrasi" >&2; exit 1; }

echo "Menyiapkan skema public kosong"
psql_q -c "DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;" >/dev/null
awal="$(hitung)"

echo "1/3 Terapkan ${#berkas[@]} migrasi"
for f in "${berkas[@]}"; do jalankan up "$f"; done
penuh="$(hitung)"
echo "    $penuh"

echo "2/3 Batalkan semua migrasi"
for (( i=${#berkas[@]}-1; i>=0; i-- )); do jalankan down "${berkas[$i]}"; done
kosong="$(hitung)"
echo "    $kosong"
if [ "$kosong" != "$awal" ]; then
  echo "GAGAL: setelah semua down, skema tidak kembali seperti awal ($awal)" >&2
  exit 1
fi

echo "3/3 Terapkan lagi"
for f in "${berkas[@]}"; do jalankan up "$f"; done
ulang="$(hitung)"
if [ "$ulang" != "$penuh" ]; then
  echo "GAGAL: hasil penerapan kedua ($ulang) berbeda dari yang pertama ($penuh)" >&2
  exit 1
fi

echo "Berhasil: $ulang"
