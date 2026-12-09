# Migrasi database

Migrasi skema PostgreSQL untuk MVP 2.0. Penjelasan setiap tabel ada di [`mvp/2.0/database.md`](../../mvp/2.0/database.md).

Folder ini adalah **satu-satunya sumber skema**. Perubahan skema apa pun ditulis sebagai berkas migrasi baru di sini, bukan dengan mengubah migrasi lama.

## Format berkas

Satu berkas per perubahan, dengan nama:

```
<YYYYMMDDHHMMSS>_<keterangan_singkat>.sql
```

Contoh: `20261209100300_buat_tabel_event.sql`. Awalan waktu menentukan urutan.

Isi berkas memakai format [dbmate](https://github.com/amacneil/dbmate):

```sql
-- migrate:up
CREATE TABLE contoh (...);

-- migrate:down
DROP TABLE contoh;
```

- Bagian `up` menerapkan perubahan, bagian `down` membatalkannya persis.
- Setiap berkas berjalan dalam satu transaksi.
- Nama tabel dan kolom dalam bahasa Indonesia, `snake_case`, bentuk tunggal. Waktu selalu `timestamptz`.

## Aturan

1. **Jangan mengubah migrasi yang sudah masuk `master`.** Buat migrasi baru untuk memperbaikinya.
2. **Satu perubahan per berkas, satu berkas per commit.**
3. **Bagian `down` wajib ada** dan harus mengembalikan skema ke keadaan sebelum `up`.
4. Perubahan pada tabel besar (misalnya `ucapan`) harus aman dijalankan saat aplikasi hidup: tambah kolom dengan nilai bawaan yang boleh `NULL` dulu, isi datanya, lalu tambahkan `NOT NULL` di migrasi berikutnya. Indeks baru memakai `CREATE INDEX CONCURRENTLY` di berkas tersendiri, diawali `-- migrate:up transaction:false`.
5. Setelah menambah migrasi, jalankan `uji.sh` (lihat di bawah) dan perbarui `mvp/2.0/database.md` bila maknanya berubah.

## Menjalankan

Dengan dbmate (Docker, tanpa memasang apa pun):

```bash
docker run --rm --network host -v "$PWD/server/migrasi:/db/migrations" -e DATABASE_URL="postgres://user:sandi@localhost:5432/layar_ucapan?sslmode=disable" ghcr.io/amacneil/dbmate up
```

Perintah lain: `rollback` (batalkan satu migrasi terakhir), `status` (daftar migrasi yang sudah dan belum diterapkan).

## Menguji

`uji.sh` memastikan semua migrasi bisa diterapkan, dibatalkan seluruhnya, lalu diterapkan lagi tanpa galat. Skrip ini hanya butuh `psql` dan **menghapus seluruh isi skema `public`** di database tujuan, jadi pakai database kosong khusus uji:

```bash
DATABASE_URL="postgres://postgres@localhost:5432/uji_migrasi" server/migrasi/uji.sh
```

## Daftar migrasi

| Berkas | Isi |
| --- | --- |
| `20261209100000_pasang_ekstensi.sql` | Ekstensi `citext` dan `pgcrypto` |
| `20261209100100_buat_tabel_pengguna.sql` | Pengguna (pemilik dan panitia) |
| `20261209100200_buat_tabel_sesi.sql` | Sesi masuk dasbor |
| `20261209100300_buat_tabel_event.sql` | Event, status, paket, tampilan, fitur, sakelar saat acara |
| `20261209100400_buat_tabel_event_anggota.sql` | Pemilik dan panitia per event |
| `20261209100500_buat_tabel_undangan.sql` | Undangan panitia |
| `20261209100600_buat_tabel_moderator.sql` | Moderator bernama dengan PIN |
| `20261209100700_buat_tabel_layar.sql` | Perangkat layar |
| `20261209100800_buat_tabel_latar.sql` | Latar unggahan |
| `20261209100900_buat_tabel_foto.sql` | Foto selfie |
| `20261209101000_buat_tabel_ucapan.sql` | Ucapan tamu |
| `20261209101100_buat_tabel_riwayat_moderasi.sql` | Riwayat keputusan dan sakelar |
| `20261209101200_buat_tabel_statistik_event.sql` | Statistik per 5 menit |
| `20261209101300_buat_tabel_ekspor.sql` | File cetak dan rekap |
| `20261209101400_buat_tabel_galeri.sql` | Tautan galeri keluarga |
| `20261209101500_buat_tabel_pesanan.sql` | Pesanan pembayaran |
| `20261209101600_buat_tabel_webhook_pembayaran.sql` | Notifikasi payment gateway |
| `20261209101700_buat_tabel_kredit_event.sql` | Kredit paket Per Event |
| `20261209101800_buat_tabel_langganan.sql` | Langganan paket Organisasi |
