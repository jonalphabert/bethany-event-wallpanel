import { createHash, timingSafeEqual } from 'node:crypto';
import { EFFECT_TYPES } from './config.js';
import { RateLimiter } from './ratelimit.js';
import { validateUcapan } from './validate.js';

const WALL_ROOM = 'wall';
const MODERASI_ROOM = 'moderasi';

const digest = (value) => createHash('sha256').update(String(value)).digest();

/** Bentuk ucapan untuk wall dan publik: foto hanya bila disetujui tampil bersama fotonya. */
export function publicItem(it, fotos) {
  return {
    id: it.id,
    nama: it.nama,
    ucapan: it.ucapan,
    foto: it.foto && !it.fotoDibuang ? fotos.url(it.foto) : null,
    createdAt: it.createdAt
  };
}

function moderasiItem(it, fotos) {
  return {
    id: it.id,
    nama: it.nama,
    ucapan: it.ucapan,
    foto: it.foto ? fotos.url(it.foto) : null,
    createdAt: it.createdAt,
    keputusan: it.keputusan || null,
    diputuskanPada: it.diputuskanPada || null,
    otomatis: it.otomatis === true,
    kataKasar: it.kataKasar || null,
    namaDisamarkan: it.namaDisamarkan || null
  };
}

/** Status yang dikirim ke ponsel pengirim: menunggu | tampil | teks | sembunyi | otomatis */
function statusPengirim(it) {
  if (it.status === 'menunggu') return 'menunggu';
  if (it.otomatis) return 'otomatis';
  return it.keputusan || 'tampil';
}

export function setupRealtime(io, { store, tokens, fotos, config, kataKasar }) {
  const pinDigest = digest(config.moderasiPin);
  // Lima PIN salah per alamat IP dalam 5 menit, lalu ditolak sementara
  const pinGagal = new RateLimiter(5, 5 * 60 * 1000);
  // Ponsel yang menunggu kabar moderasi: id ucapan → id socket
  const pengirim = new Map();

  const snapshot = () => ({
    silent: store.silent,
    selfie: store.selfieAllowed,
    menunggu: store.pending().map((it) => moderasiItem(it, fotos)),
    // Ucapan yang sudah disetujui: 8 terbaru (semuanya lewat moderasi:riwayat)
    riwayat: store.approved(8).map((it) => moderasiItem(it, fotos)),
    jumlahRiwayat: store.approved().length,
    // Semua ucapan yang disembunyikan, supaya tidak ada yang tergeser dan terlewat
    disembunyikan: store.hidden().map((it) => moderasiItem(it, fotos)),
    jumlah: store.counts()
  });
  // Pengaturan yang perlu diketahui ponsel jemaat
  const pengaturanPublik = () => ({ selfie: store.selfieAllowed });
  const kabariModerasi = () => io.to(MODERASI_ROOM).emit('moderasi:status', snapshot());
  const kabariPengirim = (it) => {
    const sid = pengirim.get(it.id);
    if (!sid) return;
    const kabar = { id: it.id, status: statusPengirim(it) };
    // Ucapan yang akhirnya disetujui mendapat token efek baru bila tokennya sudah dicabut atau habis
    if (it.status === 'tampil' && !tokens.hasItem(it.id)) {
      kabar.token = tokens.issue(it.nama, it.id);
      kabar.cooldownMs = config.effectCooldownMs;
    }
    io.to(sid).emit('ucapan:status', kabar);
  };

  io.on('connection', (socket) => {
    let lastSentAt = 0;
    const forwarded = socket.handshake.headers['x-forwarded-for'];
    const ip = config.trustProxy && forwarded ? String(forwarded).split(',')[0].trim() : socket.handshake.address;

    // Layar LED bergabung dan menerima koleksi ucapan yang sudah tampil
    socket.on('wall:gabung', (...args) => {
      // ack selalu argumen terakhir, dengan atau tanpa payload
      const ack = args[args.length - 1];
      socket.join(WALL_ROOM);
      if (typeof ack === 'function') ack({ ok: true, ucapan: store.visible().map((it) => publicItem(it, fotos)) });
    });

    // Ponsel jemaat meminta pengaturan terbaru (misalnya apakah selfie diizinkan)
    socket.on('pengaturan:ambil', (...args) => {
      const ack = args[args.length - 1];
      if (typeof ack === 'function') ack({ ok: true, ...pengaturanPublik() });
    });

    // Jemaat mengirim ucapan dari ponsel, dengan atau tanpa selfie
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
      let foto = null;
      if (payload?.fotoId) {
        // Selfie dinonaktifkan tim multimedia: ucapan harus dikirim tanpa foto
        if (!store.selfieAllowed) {
          ack({ ok: false, selfieNonaktif: true, error: 'Selfie sedang tidak diterima. Kirim ucapanmu tanpa foto.' });
          return;
        }
        if (!fotos.exists(payload.fotoId)) {
          ack({ ok: false, fotoGagal: true, error: 'Foto belum terunggah. Unggah lagi atau kirim tanpa foto.' });
          return;
        }
        foto = payload.fotoId;
      }

      lastSentAt = now;
      // Nama berisi kata kasar diganti "Seseorang"; ucapannya tetap diperiksa terpisah
      let { nama, ucapan } = result.value;
      const kataNama = kataKasar?.cek(nama);
      const namaDisamarkan = kataNama ? { asli: nama, kata: kataNama } : null;
      if (namaDisamarkan) nama = config.namaPengganti;
      // Ucapan berisi kata kasar langsung diturunkan, tidak pernah sampai ke wall
      const kataUcapan = kataKasar?.cek(ucapan);
      const terdeteksi = kataUcapan ? { kolom: 'ucapan', kata: kataUcapan } : null;
      const item = store.add({ nama, ucapan, foto, kataKasar: terdeteksi, namaDisamarkan });
      if (foto) fotos.lepas(foto);
      if (namaDisamarkan) console.log(`[kata-kasar] Nama pada ucapan ${item.id} diganti "${nama}" (kata: "${kataNama}")`);

      // Token efek memakai nama yang sudah bersih, jadi tetap diberikan meski ucapannya diturunkan
      const token = tokens.issue(item.nama, item.id);
      const infoNama = { nama: item.nama, namaDisamarkan: !!namaDisamarkan };

      if (item.otomatis) {
        console.log(`[kata-kasar] Ucapan ${item.id} diturunkan otomatis (kata: "${terdeteksi.kata}")`);
        // Tetap dipantau: bila tim multimedia membatalkan, ponsel pengirim ikut dikabari
        pengirim.set(item.id, socket.id);
        kabariModerasi();
        ack({
          ok: true,
          id: item.id,
          nomor: store.items.length,
          menunggu: false,
          otomatis: true,
          kunci: item.kunci,
          efekDitahan: item.ditahan === true,
          ...infoNama,
          token,
          cooldownMs: config.effectCooldownMs
        });
        return;
      }

      if (item.status === 'tampil') {
        io.to(WALL_ROOM).emit('ucapan:baru', publicItem(item, fotos));
      } else {
        // Ucapan berfoto, atau semua ucapan saat mode senyap, menunggu persetujuan tim multimedia
        pengirim.set(item.id, socket.id);
        kabariModerasi();
      }
      ack({
        ok: true,
        id: item.id,
        nomor: store.items.length,
        menunggu: item.status === 'menunggu',
        kunci: item.kunci,
        ...infoNama,
        token,
        cooldownMs: config.effectCooldownMs
      });
    });

    // Ponsel yang tersambung ulang meminta kabar moderasi ucapannya lagi
    socket.on('ucapan:pantau', (payload, ack) => {
      const item = store.get(payload?.id);
      if (!item || !item.kunci || payload?.kunci !== item.kunci) {
        if (typeof ack === 'function') ack({ ok: false });
        return;
      }
      if (item.status !== 'tampil') pengirim.set(item.id, socket.id);
      if (typeof ack === 'function') ack({ ok: true, status: statusPengirim(item) });
    });

    // Efek dari ponsel: boleh berkali-kali per ucapan, dengan jeda yang sama untuk semua jenis efek
    socket.on('efek:kirim', (payload, ack) => {
      if (typeof ack !== 'function') return;
      const tipe = payload?.tipe;
      if (!EFFECT_TYPES.includes(tipe)) {
        ack({ ok: false, error: 'Efek tidak dikenal.' });
        return;
      }
      // Ucapan yang ditahan mode senyap belum boleh memunculkan namanya di wall.
      // Ucapan yang diturunkan otomatis tetap boleh mengirim efek, kecuali dibuat saat mode senyap.
      const res = tokens.use(payload?.token, (id) => {
        const it = id ? store.get(id) : null;
        return !!it && it.ditahan === true && (it.status === 'menunggu' || it.otomatis === true);
      });
      if (res.blocked) {
        ack({ ok: false, ditahan: true, error: 'Efek bisa dikirim setelah ucapanmu disetujui.' });
        return;
      }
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

    // ---------- Moderasi (tim multimedia) ----------

    socket.on('moderasi:gabung', (payload, ack) => {
      if (typeof ack !== 'function') return;
      if (pinGagal.isLimited(ip)) {
        ack({ ok: false, error: 'Terlalu banyak percobaan. Tunggu 5 menit, lalu coba lagi.' });
        return;
      }
      const pin = typeof payload?.pin === 'string' ? payload.pin.trim() : '';
      if (!pin || !timingSafeEqual(digest(pin), pinDigest)) {
        pinGagal.hit(ip);
        ack({ ok: false, error: 'PIN salah.' });
        return;
      }
      socket.data.moderator = true;
      socket.join(MODERASI_ROOM);
      ack({ ok: true, ...snapshot() });
    });

    socket.on('moderasi:keluar', (...args) => {
      const ack = args[args.length - 1];
      socket.data.moderator = false;
      socket.leave(MODERASI_ROOM);
      if (typeof ack === 'function') ack({ ok: true });
    });

    socket.on('moderasi:putuskan', (payload, ack) => {
      if (typeof ack !== 'function') return;
      if (!socket.data.moderator) {
        ack({ ok: false, error: 'Masuk dengan PIN terlebih dahulu.' });
        return;
      }
      const item = store.decide(payload?.id, payload?.keputusan);
      if (!item) {
        ack({ ok: false, error: 'Ucapan ini sudah diputuskan.' });
        return;
      }
      if (item.status === 'tampil') io.to(WALL_ROOM).emit('ucapan:baru', publicItem(item, fotos));
      else tokens.revokeItem(item.id);
      kabariPengirim(item);
      kabariModerasi();
      ack({ ok: true });
    });

    // Mode senyap: semua ucapan baru ditahan dulu sampai disetujui
    socket.on('moderasi:silent', async (payload, ack) => {
      if (typeof ack !== 'function') return;
      if (!socket.data.moderator) {
        ack({ ok: false, error: 'Masuk dengan PIN terlebih dahulu.' });
        return;
      }
      if (typeof payload?.aktif !== 'boolean') {
        ack({ ok: false, error: 'Permintaan tidak valid.' });
        return;
      }
      await store.setSilent(payload.aktif);
      console.log(`[moderasi] Mode senyap ${store.silent ? 'dinyalakan' : 'dimatikan'}`);
      kabariModerasi();
      ack({ ok: true, silent: store.silent });
    });

    // Izin selfie: bila dimatikan, ponsel jemaat menyembunyikan pilihan selfie dan unggahan ditolak
    socket.on('moderasi:selfie', async (payload, ack) => {
      if (typeof ack !== 'function') return;
      if (!socket.data.moderator) {
        ack({ ok: false, error: 'Masuk dengan PIN terlebih dahulu.' });
        return;
      }
      if (typeof payload?.izinkan !== 'boolean') {
        ack({ ok: false, error: 'Permintaan tidak valid.' });
        return;
      }
      await store.setSelfieAllowed(payload.izinkan);
      console.log(`[moderasi] Selfie ${store.selfieAllowed ? 'diizinkan' : 'dinonaktifkan'}`);
      // Semua ponsel yang sedang membuka /kirim langsung menyesuaikan formulirnya
      io.emit('pengaturan', pengaturanPublik());
      kabariModerasi();
      ack({ ok: true, selfie: store.selfieAllowed });
    });

    // Daftar lengkap ucapan yang sudah disetujui
    socket.on('moderasi:riwayat', (...args) => {
      const ack = args[args.length - 1];
      if (typeof ack !== 'function') return;
      if (!socket.data.moderator) {
        ack({ ok: false, error: 'Masuk dengan PIN terlebih dahulu.' });
        return;
      }
      ack({ ok: true, riwayat: store.approved().map((it) => moderasiItem(it, fotos)) });
    });

    // Menampilkan ucapan yang disembunyikan (manual atau otomatis) langsung ke wall
    socket.on('moderasi:pulihkan', (payload, ack) => {
      if (typeof ack !== 'function') return;
      if (!socket.data.moderator) {
        ack({ ok: false, error: 'Masuk dengan PIN terlebih dahulu.' });
        return;
      }
      const item = store.restore(payload?.id, payload?.keputusan, (id) => fotos.exists(id));
      if (!item) {
        ack({ ok: false, error: 'Ucapan ini sudah tidak disembunyikan.' });
        return;
      }
      io.to(WALL_ROOM).emit('ucapan:baru', publicItem(item, fotos));
      kabariPengirim(item);
      kabariModerasi();
      ack({ ok: true });
    });

    socket.on('moderasi:batalkan', (payload, ack) => {
      if (typeof ack !== 'function') return;
      if (!socket.data.moderator) {
        ack({ ok: false, error: 'Masuk dengan PIN terlebih dahulu.' });
        return;
      }
      const res = store.undo(payload?.id, (id) => fotos.exists(id));
      if (!res) {
        ack({ ok: false, error: 'Keputusan ini tidak bisa dibatalkan.' });
        return;
      }
      // Ucapan yang sudah tampil ditarik lagi dari wall
      if (res.sebelumnya === 'tampil') io.to(WALL_ROOM).emit('ucapan:hapus', { id: res.item.id });
      kabariPengirim(res.item);
      kabariModerasi();
      ack({ ok: true });
    });

    socket.on('disconnect', () => {
      for (const [id, sid] of pengirim) if (sid === socket.id) pengirim.delete(id);
    });
  });
}
