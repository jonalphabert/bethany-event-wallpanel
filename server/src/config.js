import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const dataFile = process.env.DATA_FILE ?? path.resolve(here, '../data/ucapan.json');

export const config = {
  port: Number(process.env.PORT) || 3000,
  isProduction: process.env.NODE_ENV === 'production',
  // Folder hasil build client (dipakai saat production)
  clientDist: process.env.CLIENT_DIST || path.resolve(here, '../../client/dist'),
  // File JSON tempat ucapan disimpan; kosongkan untuk menyimpan di memori saja
  dataFile,
  // Origin yang boleh membuka koneksi Socket.IO saat development (Vite)
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
  limits: {
    nama: 40,
    ucapan: 100
  },
  // Jeda minimal antar kiriman dari satu koneksi (ms)
  sendCooldownMs: Number(process.env.SEND_COOLDOWN_MS) || 5000,
  // Token efek bisa dipakai berulang dan kedaluwarsa setelah waktu ini (ms)
  effectTokenTtlMs: Number(process.env.EFFECT_TOKEN_TTL_MS) || 10 * 60 * 1000,
  // Jeda minimal antar efek dari satu ucapan, berlaku untuk semua jenis efek (ms)
  effectCooldownMs: Number(process.env.EFFECT_COOLDOWN_MS) || 3000,
  // Folder foto selfie (bawaan: folder "foto" di samping file data)
  fotoDir: process.env.FOTO_DIR || path.resolve(path.dirname(dataFile || path.resolve(here, '../data/ucapan.json')), 'foto'),
  // Ukuran mentah maksimal satu unggahan (ponsel biasanya sudah mengompres ke ±60 KB)
  fotoMaxBytes: Number(process.env.FOTO_MAX_BYTES) || 8 * 1024 * 1024,
  // Batas unggahan foto per alamat IP dalam satu jendela waktu
  fotoRate: {
    max: Number(process.env.FOTO_RATE_MAX) || 20,
    windowMs: 10 * 60 * 1000
  },
  // Foto yang diunggah tetapi tidak pernah dikirim bersama ucapan dihapus setelah waktu ini (ms)
  fotoUploadTtlMs: 60 * 60 * 1000,
  // Foto yang dibuang moderator (Tanpa foto / Sembunyikan) masih disimpan selama ini agar bisa dibatalkan (ms)
  fotoGraceMs: 10 * 60 * 1000,
  // PIN halaman /moderasi. Bila kosong, server membuat PIN sementara dan menuliskannya di log.
  moderasiPin: process.env.MODERASI_PIN || '',
  // Daftar kata kasar tambahan, satu per baris: "kata" (kata utuh) atau "*kata*" (di mana pun dalam kata)
  badwordsFile: process.env.BADWORDS_FILE || '',
  // Pengganti nama pengirim yang mengandung kata kasar
  namaPengganti: process.env.NAMA_PENGGANTI || 'Seseorang',
  // Kata yang tidak boleh dianggap kasar, dipisah koma (misalnya nama jemaat yang mirip kata kasar)
  badwordsAllow: (process.env.BADWORDS_ALLOW || '').split(',').map((k) => k.trim()).filter(Boolean),
  // Isi "1" bila server berada di balik reverse proxy (Caddy/Nginx) agar IP jemaat terbaca benar
  trustProxy: process.env.TRUST_PROXY === '1' || process.env.TRUST_PROXY === 'true'
};

export const EFFECT_TYPES = ['confetti', 'bintang', 'lonceng', 'kembangapi', 'lilin'];
