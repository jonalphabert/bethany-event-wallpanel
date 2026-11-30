import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

export const config = {
  port: Number(process.env.PORT) || 3000,
  isProduction: process.env.NODE_ENV === 'production',
  // Folder hasil build client (dipakai saat production)
  clientDist: process.env.CLIENT_DIST || path.resolve(here, '../../client/dist'),
  // File JSON tempat ucapan disimpan; kosongkan untuk menyimpan di memori saja
  dataFile: process.env.DATA_FILE ?? path.resolve(here, '../data/ucapan.json'),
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
  effectCooldownMs: Number(process.env.EFFECT_COOLDOWN_MS) || 3000
};

export const EFFECT_TYPES = ['confetti', 'bintang', 'lonceng', 'kembangapi', 'lilin'];
