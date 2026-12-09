# Dokumentasi MVP

Semua dokumentasi produk, dikelompokkan per versi.

```
mvp/
├── 1.0/               MVP 1.0 · Salam Natal (berjalan sekarang)
│   └── README.md      Perilaku produk, alur selfie dan moderasi, event Socket.IO, REST
├── 2.0/               MVP 2.0 · Layar Ucapan (rencana)
│   ├── PRD.md         Kebutuhan produk
│   ├── arsitektur.md  Komponen, realtime, deploy, keamanan
│   └── database.md    Penjelasan skema, kunci Redis, masa simpan, migrasi data MVP 1
└── design/            Sumber kanvas desain (satu kanvas, dua halaman: MVP 1 dan MVP 2)
```

| Versi | Status | Ringkasan |
| --- | --- | --- |
| [1.0 · Salam Natal](1.0/README.md) | Berjalan di `master` | Satu acara Natal, satu layar LED, satu PIN moderasi. Selfie, penyaring kata kasar, mode senyap, izin selfie |
| [2.0 · Layar Ucapan](2.0/PRD.md) | Draf PRD, desain selesai | Produk berbayar multi-event: banyak event per akun, moderator dengan PIN masing-masing, 11 tema, latar sendiri, status layar, rekap |

Migrasi database MVP 2.0 (DDL PostgreSQL) ada di [`server/migrasi/`](../server/migrasi/README.md).

Cara memasang dan menjalankan aplikasi ada di [README utama](../README.md).
