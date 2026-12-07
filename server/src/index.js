import { randomInt } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { Server } from 'socket.io';
import { config } from './config.js';
import { FotoStore } from './foto.js';
import { pendeteksiDariConfig } from './kataKasar/index.js';
import { RateLimiter } from './ratelimit.js';
import { publicItem, setupRealtime } from './realtime.js';
import { EffectTokens, UcapanStore } from './store.js';

if (!config.moderasiPin) {
  config.moderasiPin = String(randomInt(100000, 1000000));
  console.warn(`[moderasi] MODERASI_PIN belum diatur. PIN sementara: ${config.moderasiPin} (berubah setiap server dimulai ulang)`);
}

const store = new UcapanStore(config.dataFile);
await store.load();
const tokens = new EffectTokens(config.effectTokenTtlMs, config.effectCooldownMs);
const fotos = new FotoStore(config.fotoDir, config.fotoUploadTtlMs);
await fotos.init();
const kataKasar = pendeteksiDariConfig(config);
const fotoLimiter = new RateLimiter(config.fotoRate.max, config.fotoRate.windowMs);

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', config.trustProxy);
app.use(express.json({ limit: '10kb' }));

app.get('/api/health', (_req, res) => {
  const c = store.counts();
  res.json({ ok: true, ucapan: c.tampil, menunggu: c.menunggu });
});

// Hanya ucapan yang sudah tampil di wall
app.get('/api/ucapan', (_req, res) => {
  res.json(store.visible().map((it) => publicItem(it, fotos)));
});

// Unggah selfie: badan request berisi gambar mentah (ponsel sudah mengompresnya)
app.post(
  '/api/foto',
  (req, res, next) => {
    // Selfie dinonaktifkan tim multimedia: tolak sebelum badan request dibaca
    if (!store.selfieAllowed) {
      res.status(403).json({ ok: false, selfieNonaktif: true, error: 'Selfie sedang tidak diterima. Kirim ucapanmu tanpa foto.' });
      return;
    }
    if (!fotoLimiter.hit(req.ip)) {
      res.status(429).json({ ok: false, error: 'Terlalu banyak unggahan. Coba lagi beberapa menit lagi.' });
      return;
    }
    next();
  },
  express.raw({ type: ['image/*', 'application/octet-stream'], limit: config.fotoMaxBytes }),
  async (req, res) => {
    if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
      res.status(400).json({ ok: false, error: 'Foto kosong.' });
      return;
    }
    try {
      const { id, bytes } = await fotos.simpan(req.body);
      res.status(201).json({ ok: true, fotoId: id, url: fotos.url(id), bytes });
    } catch {
      res.status(415).json({ ok: false, error: 'File bukan gambar yang didukung. Coba foto lain.' });
    }
  }
);

// Nama file foto = hash isinya, jadi aman di-cache selamanya oleh browser dan wall
app.use(
  '/foto',
  express.static(config.fotoDir, { index: false, immutable: true, maxAge: '365d', fallthrough: false })
);

// Production: sajikan hasil build React dari server yang sama
if (config.isProduction && fs.existsSync(config.clientDist)) {
  app.use(express.static(config.clientDist, { index: false, maxAge: '1h' }));
  app.get(['/', '/kirim', '/wall', '/moderasi'], (_req, res) => {
    res.sendFile(path.join(config.clientDist, 'index.html'));
  });
}

// Galat request (misalnya foto terlalu besar) dibalas JSON, bukan halaman HTML
app.use((err, _req, res, _next) => {
  const status = err.status || err.statusCode || 500;
  if (status === 413) {
    res.status(413).json({ ok: false, error: 'Ukuran foto terlalu besar.' });
    return;
  }
  if (status === 404) {
    res.status(404).json({ ok: false, error: 'Tidak ditemukan.' });
    return;
  }
  if (status >= 500) console.error('[server]', err);
  res.status(status).json({ ok: false, error: 'Permintaan tidak bisa diproses.' });
});

// Bersihkan foto yang tidak terpakai saat mulai dan setiap 5 menit
async function bersihkanFoto() {
  fotoLimiter.sweep();
  const removed = await fotos.bersihkan(store.fotoDipakai(config.fotoGraceMs));
  if (removed) console.log(`[foto] ${removed} foto tidak terpakai dihapus`);
}
await bersihkanFoto();
setInterval(bersihkanFoto, 5 * 60 * 1000).unref();

const server = http.createServer(app);
const io = new Server(server, {
  cors: config.isProduction ? undefined : { origin: config.corsOrigin }
});
setupRealtime(io, { store, tokens, fotos, config, kataKasar });

server.listen(config.port, () => {
  console.log(`[server] Salam Natal berjalan di http://localhost:${config.port} (${config.isProduction ? 'production' : 'development'})`);
});

async function shutdown() {
  await store.flush();
  io.close();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 3000).unref();
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
