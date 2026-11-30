# Desain Salam Natal

Desain website ucapan Natal untuk layar LED gereja. Jemaat mengirim ucapan dari ponsel (`/kirim`), lalu ucapan diterima secara real-time lewat Socket.IO dan ditampilkan bergiliran di wallpanel (`/wall`).

Folder ini berisi sumber kanvas desain (artboard `.dc.html` dan indeks `canvas.json`). Berkas-berkas ini adalah mockup dan prototipe desain, bukan kode produksi. Artboard memerlukan runtime kanvas Design untuk dirender (`support.js`), jadi tidak bisa dibuka langsung di peramban.

Kanvas asli (privat, hanya bisa dibuka setelah dibagikan):
- Salam Natal: https://claude.ai/artifact/GSPM7diBwkTqoKqymwwz56
- Salam Natal · Pohon Ucapan: https://claude.ai/artifact/TqyCVY7r363ACuheUYYee2

## Arah visual

| Token | Nilai | Dipakai untuk |
| --- | --- | --- |
| Hijau cemara | `#123B32` | Latar |
| Krem kertas | `#FFF5E3` | Kartu, formulir |
| Merah anggur | `#842D40` | Tombol utama, nama pengirim |
| Emas redup | `#D6B779` | Ornamen, cap bintang |
| Lora Semibold | — | Judul dan isi ucapan |
| DM Sans | — | Label, tombol, nama pengirim |

Motif penghubung: Bintang Betlehem. Di ponsel ia menjadi perangko di sudut formulir, di LED menjadi cap emas di kartu.

## `salam-natal/` (versi utama)

| Artboard | Isi |
| --- | --- |
| `Main.dc.html` | `/kirim` formulir interaktif (Nama 40, Ucapan 100 karakter, mengirim, terkirim, gagal, tombol efek) |
| `Kirim-Mengirim.dc.html` | Keadaan "Mengirim…" |
| `Kirim-Terkirim.dc.html` | Amplop dengan cap bintang dan pilihan efek "Ramaikan layar gereja" |
| `Kirim-Efek.dc.html` | Efek sudah dipilih (satu efek untuk setiap ucapan) |
| `Kirim-Gagal.dc.html` | Gagal terkirim, isi formulir tetap ada, tombol "Coba lagi" |
| `Wall.dc.html` | `/wall` 1920 × 1080 interaktif: tumpukan kartu, antrean Socket.IO, efek boneka |
| `Wall-Kosong.dc.html` | Belum ada pesan: "Selamat Natal" |
| `Wall-Batas.dc.html` | Uji batas 100 karakter ucapan dan 40 karakter nama |
| `Wall-Efek.dc.html` | Bingkai diam efek Confetti dan Kembang api |

### Siklus kartu di `/wall`
- Kartu berikutnya menunggu di belakang tumpukan.
- Diangkat 380 ms → diselipkan ke belakang 450 ms (kartu berikutnya maju) → diam 5 detik.
- Kemiringan tumpukan berganti kiri dan kanan di setiap giliran; kartu depan maksimal ±1,3°.
- Pesan baru tampil setelah kartu aktif selesai, sesuai urutan diterima, lalu perulangan koleksi berlanjut. Satu ucapan saja: kartu tetap tampil.
- Reduced motion: hanya memudar, tanpa gerak.

### Efek "Ramaikan layar"
- Lima efek: Confetti, Hujan bintang, Lonceng, Kembang api, Lilin.
- Ponsel: ack ucapan membawa token sekali pakai, lalu `socket.emit('efek', { token, tipe })`. Server menolak token yang sudah dipakai.
- Wall: `socket.on('efek', cmd)`. Boneka bulat (ornamen) atau segitiga (cemara) muncul dari bawah, acak di sisi kiri atau kanan, menyemburkan efek, lalu menampilkan nama pengirim. Total ±4,4 detik, maksimal dua efek bersamaan, lapisan efek di bawah kartu.

## `pohon-ucapan/` (versi alternatif)

| Artboard | Isi |
| --- | --- |
| `Main.dc.html` | `/wall` interaktif: setiap ucapan turun seperti salju dan menggantung sebagai ornamen di pohon cemara |
| `Wall-Bintang.dc.html` | Ucapan ke-40: Bintang Betlehem di puncak pohon menyala |
| `Kirim.dc.html` | `/kirim` dengan pilihan warna ornamen (Emas, Merah, Krem) |
| `Kirim-Terkirim.dc.html` | "Ornamen emasmu yang ke-27 sudah tergantung di pohon jemaat." |
