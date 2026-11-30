import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { Server } from 'socket.io';
import { config, EFFECT_TYPES } from './config.js';
import { EffectTokens, UcapanStore } from './store.js';
import { validateUcapan } from './validate.js';

const store = new UcapanStore(config.dataFile);
await store.load();
const tokens = new EffectTokens(config.effectTokenTtlMs, config.effectCooldownMs);

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '10kb' }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, ucapan: store.list().length });
});

app.get('/api/ucapan', (_req, res) => {
  res.json(store.list());
});

// Production: sajikan hasil build React dari server yang sama
if (config.isProduction && fs.existsSync(config.clientDist)) {
  app.use(express.static(config.clientDist, { index: false, maxAge: '1h' }));
  app.get(['/', '/kirim', '/wall'], (_req, res) => {
    res.sendFile(path.join(config.clientDist, 'index.html'));
  });
}

const server = http.createServer(app);
const io = new Server(server, {
  cors: config.isProduction ? undefined : { origin: config.corsOrigin }
});

const WALL_ROOM = 'wall';

io.on('connection', (socket) => {
  let lastSentAt = 0;

  // Layar LED bergabung dan menerima seluruh koleksi ucapan
  socket.on('wall:gabung', (...args) => {
    // ack selalu argumen terakhir, dengan atau tanpa payload
    const ack = args[args.length - 1];
    socket.join(WALL_ROOM);
    if (typeof ack === 'function') ack({ ok: true, ucapan: store.list() });
  });

  // Jemaat mengirim ucapan dari ponsel
  socket.on('ucapan:kirim', (payload, ack) => {
    if (typeof ack !== 'function') return;
    const now = Date.now();
    if (now - lastSentAt < config.sendCooldownMs) {
      ack({ ok: false, error: 'Tunggu sebentar sebelum mengirim lagi.' });
      return;
    }
    const result = validateUcapan(payload, config.limits);
    if (result.error) {
      ack({ ok: false, error: result.error });
      return;
    }
    lastSentAt = now;
    const item = store.add(result.value);
    const token = tokens.issue(item.nama);
    io.to(WALL_ROOM).emit('ucapan:baru', item);
    ack({ ok: true, id: item.id, nomor: store.list().length, token, cooldownMs: config.effectCooldownMs });
  });

  // Efek dari ponsel: boleh berkali-kali per ucapan, dengan jeda yang sama untuk semua jenis efek
  socket.on('efek:kirim', (payload, ack) => {
    if (typeof ack !== 'function') return;
    const tipe = payload?.tipe;
    if (!EFFECT_TYPES.includes(tipe)) {
      ack({ ok: false, error: 'Efek tidak dikenal.' });
      return;
    }
    const res = tokens.use(payload?.token);
    if (res.expired) {
      ack({ ok: false, expired: true, error: 'Waktu kirim efek untuk ucapan ini sudah habis.' });
      return;
    }
    if (res.retryInMs) {
      ack({ ok: false, retryInMs: res.retryInMs, error: 'Tunggu sebentar sebelum mengirim efek lagi.' });
      return;
    }
    io.to(WALL_ROOM).emit('efek', { type: tipe, name: res.nama });
    ack({ ok: true, cooldownMs: config.effectCooldownMs });
  });
});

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
