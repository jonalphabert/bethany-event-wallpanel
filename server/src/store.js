import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

/**
 * Status ucapan:
 * - tampil: ada di koleksi wall
 * - menunggu: membawa selfie, atau ditahan karena mode senyap aktif, menunggu keputusan tim multimedia
 * - disembunyikan: ditolak tim multimedia, atau diturunkan otomatis karena mengandung kata kasar
 *
 * Keputusan moderasi: 'tampil' (dengan foto), 'teks' (tampil tanpa foto), 'sembunyi'.
 */
export const KEPUTUSAN = ['tampil', 'teks', 'sembunyi'];

/**
 * Penyimpanan ucapan. Data disimpan di memori dan, bila `dataFile` diisi,
 * ditulis ke file JSON supaya tidak hilang saat server dimulai ulang.
 */
export class UcapanStore {
  constructor(dataFile) {
    this.dataFile = dataFile || null;
    // Pengaturan (mode senyap, izin selfie) disimpan terpisah di samping file data
    this.settingsFile = this.dataFile ? path.join(path.dirname(this.dataFile), 'pengaturan.json') : null;
    this.items = [];
    // Mode senyap: semua ucapan baru ditahan dulu sampai disetujui tim multimedia
    this.silent = false;
    // Izin selfie: bila dimatikan, jemaat hanya bisa mengirim ucapan tanpa foto
    this.selfieAllowed = true;
    this.saveTimer = null;
  }

  async load() {
    if (!this.dataFile) return;
    try {
      const raw = await fs.readFile(this.dataFile, 'utf8');
      const parsed = JSON.parse(raw);
      // Data lama (sebelum ada moderasi) dianggap sudah tampil
      if (Array.isArray(parsed)) this.items = parsed.map((it) => ({ status: 'tampil', foto: null, ...it }));
    } catch (err) {
      if (err.code !== 'ENOENT') console.warn('[store] Gagal membaca data:', err.message);
    }
    try {
      const settings = JSON.parse(await fs.readFile(this.settingsFile, 'utf8'));
      this.silent = settings?.silent === true;
      // Pengaturan lama (sebelum ada izin selfie) dianggap mengizinkan selfie
      this.selfieAllowed = settings?.selfie !== false;
    } catch (err) {
      if (err.code !== 'ENOENT') console.warn('[store] Gagal membaca pengaturan:', err.message);
    }
  }

  get(id) {
    return this.items.find((it) => it.id === id) || null;
  }

  /** Ucapan yang tampil di wall, sesuai urutan masuk. */
  visible() {
    return this.items.filter((it) => it.status === 'tampil');
  }

  /** Ucapan yang menunggu keputusan (berfoto atau ditahan mode senyap), yang terlama lebih dulu. */
  pending() {
    return this.items.filter((it) => it.status === 'menunggu');
  }

  /** Ucapan yang sudah disetujui tim multimedia, yang terbaru lebih dulu. Tanpa `limit`: semuanya. */
  approved(limit) {
    const list = this.items
      .filter((it) => it.status === 'tampil' && it.keputusan && it.diputuskanPada)
      .sort((a, b) => b.diputuskanPada.localeCompare(a.diputuskanPada));
    return limit ? list.slice(0, limit) : list;
  }

  /** Semua ucapan yang disembunyikan (manual atau otomatis), yang terbaru lebih dulu. */
  hidden() {
    return this.items
      .filter((it) => it.status === 'disembunyikan')
      .sort((a, b) => (b.diputuskanPada || b.createdAt).localeCompare(a.diputuskanPada || a.createdAt));
  }

  counts() {
    const c = { tampil: 0, menunggu: 0, disembunyikan: 0 };
    for (const it of this.items) c[it.status] = (c[it.status] || 0) + 1;
    return c;
  }

  /**
   * Menambah ucapan.
   * - `kataKasar` ({ kolom, kata }): kata kasar di isi ucapan. Ucapan langsung disembunyikan dan
   *   tercatat di riwayat moderasi supaya bisa dibatalkan.
   * - `namaDisamarkan` ({ asli, kata }): nama asli yang diganti karena mengandung kata kasar,
   *   hanya untuk dilihat tim multimedia.
   */
  add({ nama, ucapan, foto = null, kataKasar = null, namaDisamarkan = null }) {
    if (kataKasar) {
      const now = new Date().toISOString();
      const item = {
        id: randomUUID(),
        kunci: randomUUID(),
        nama,
        ucapan,
        foto,
        status: 'disembunyikan',
        createdAt: now,
        keputusan: 'sembunyi',
        diputuskanPada: now,
        fotoDibuang: true,
        otomatis: true,
        kataKasar,
        namaDisamarkan,
        // Efek tetap boleh, kecuali mode senyap aktif (nama belum boleh muncul sebelum disetujui)
        ditahan: this.silent
      };
      this.items.push(item);
      this.scheduleSave();
      return item;
    }
    const item = {
      id: randomUUID(),
      // Rahasia pengirim: hanya ponsel pengirim yang boleh memantau ucapan ini dan menerima token efek baru
      kunci: randomUUID(),
      nama,
      ucapan,
      foto,
      status: foto || this.silent ? 'menunggu' : 'tampil',
      createdAt: new Date().toISOString(),
      namaDisamarkan
    };
    // Ditandai supaya nama pengirim tidak muncul di wall (lewat efek) sebelum disetujui
    if (!foto && this.silent) item.ditahan = true;
    this.items.push(item);
    this.scheduleSave();
    return item;
  }

  /** Menerapkan keputusan moderasi pada ucapan yang sedang menunggu. */
  decide(id, keputusan) {
    const item = this.get(id);
    if (!item || item.status !== 'menunggu' || !KEPUTUSAN.includes(keputusan)) return null;
    item.keputusan = keputusan;
    item.diputuskanPada = new Date().toISOString();
    item.status = keputusan === 'sembunyi' ? 'disembunyikan' : 'tampil';
    item.fotoDibuang = keputusan !== 'tampil';
    item.ditahan = false;
    item.otomatis = false;
    this.scheduleSave();
    return item;
  }

  /**
   * Menampilkan ucapan yang disembunyikan (manual atau otomatis) langsung ke wall.
   * keputusan: 'tampil' (dengan foto bila masih ada) atau 'teks'.
   */
  restore(id, keputusan, fotoMasihAda) {
    const item = this.get(id);
    if (!item || item.status !== 'disembunyikan' || !['tampil', 'teks'].includes(keputusan)) return null;
    if (item.foto && !fotoMasihAda(item.foto)) item.foto = null;
    item.status = 'tampil';
    item.keputusan = keputusan;
    item.diputuskanPada = new Date().toISOString();
    item.fotoDibuang = keputusan !== 'tampil';
    item.otomatis = false;
    item.ditahan = false;
    this.scheduleSave();
    return item;
  }

  /** Membatalkan keputusan: ucapan kembali menunggu. Mengembalikan status sebelum dibatalkan. */
  undo(id, fotoMasihAda) {
    const item = this.get(id);
    if (!item || !item.keputusan) return null;
    const sebelumnya = item.status;
    item.status = 'menunggu';
    item.keputusan = null;
    item.diputuskanPada = null;
    item.fotoDibuang = false;
    // Keputusan otomatis dibatalkan: tim multimedia yang memutuskan (kataKasar tetap disimpan sebagai catatan)
    item.otomatis = false;
    if (item.foto && !fotoMasihAda(item.foto)) item.foto = null;
    // Efek hanya ditahan bila mode senyap sedang aktif (nama belum boleh muncul sebelum disetujui)
    item.ditahan = !item.foto && this.silent;
    this.scheduleSave();
    return { item, sebelumnya };
  }

  /**
   * Id foto yang masih harus disimpan. Foto yang dibuang (Tanpa foto / Sembunyikan)
   * masih disimpan selama `graceMs` supaya keputusan bisa dibatalkan, lalu dilepas.
   */
  fotoDipakai(graceMs) {
    const keep = new Set();
    const now = Date.now();
    let changed = false;
    for (const it of this.items) {
      if (!it.foto) continue;
      const dibuang = it.status === 'disembunyikan' || it.fotoDibuang;
      if (!dibuang) {
        keep.add(it.foto);
      } else if (it.diputuskanPada && now - Date.parse(it.diputuskanPada) < graceMs) {
        keep.add(it.foto);
      } else {
        it.foto = null;
        changed = true;
      }
    }
    if (changed) this.scheduleSave();
    return keep;
  }

  /** Menyalakan atau mematikan mode senyap; disimpan segera. */
  async setSilent(aktif) {
    this.silent = aktif === true;
    await this.saveSettings();
  }

  /** Mengizinkan atau menonaktifkan unggahan selfie; disimpan segera. */
  async setSelfieAllowed(izinkan) {
    this.selfieAllowed = izinkan === true;
    await this.saveSettings();
  }

  async saveSettings() {
    if (!this.settingsFile) return;
    try {
      await fs.mkdir(path.dirname(this.settingsFile), { recursive: true });
      const tmp = `${this.settingsFile}.tmp`;
      await fs.writeFile(tmp, JSON.stringify({ silent: this.silent, selfie: this.selfieAllowed }, null, 2));
      await fs.rename(tmp, this.settingsFile);
    } catch (err) {
      console.error('[store] Gagal menyimpan pengaturan:', err.message);
    }
  }

  scheduleSave() {
    if (!this.dataFile) return;
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      this.save();
    }, 300);
  }

  /** Tulis segera bila masih ada perubahan yang tertunda (dipakai saat server berhenti). */
  async flush() {
    if (!this.saveTimer) return;
    clearTimeout(this.saveTimer);
    this.saveTimer = null;
    await this.save();
  }

  async save() {
    try {
      await fs.mkdir(path.dirname(this.dataFile), { recursive: true });
      const tmp = `${this.dataFile}.tmp`;
      await fs.writeFile(tmp, JSON.stringify(this.items, null, 2));
      await fs.rename(tmp, this.dataFile);
    } catch (err) {
      console.error('[store] Gagal menyimpan data:', err.message);
    }
  }
}

/**
 * Token efek per ucapan: boleh dipakai berkali-kali sampai kedaluwarsa,
 * dengan jeda (cooldown) antar efek yang berlaku untuk semua jenis efek.
 */
export class EffectTokens {
  constructor(ttlMs, cooldownMs) {
    this.ttlMs = ttlMs;
    this.cooldownMs = cooldownMs;
    this.tokens = new Map();
  }

  issue(nama, itemId = null) {
    this.sweep();
    const token = randomUUID();
    this.tokens.set(token, { nama, itemId, expiresAt: Date.now() + this.ttlMs, lastUsedAt: 0 });
    return token;
  }

  /**
   * Memakai token untuk satu efek.
   * Hasil: { nama, itemId } bila boleh, { expired: true } bila token tidak berlaku,
   * { retryInMs } bila masih dalam masa cooldown,
   * atau { blocked: true } bila `isBlocked(itemId)` menolak (misalnya ucapan masih ditahan).
   */
  use(token, isBlocked) {
    const entry = typeof token === 'string' ? this.tokens.get(token) : undefined;
    const now = Date.now();
    if (!entry || entry.expiresAt < now) {
      if (entry) this.tokens.delete(token);
      return { expired: true };
    }
    if (isBlocked?.(entry.itemId)) return { blocked: true };
    const wait = entry.lastUsedAt + this.cooldownMs - now;
    if (wait > 0) return { retryInMs: wait };
    entry.lastUsedAt = now;
    return { nama: entry.nama, itemId: entry.itemId };
  }

  /** Apakah ucapan ini masih punya token efek yang berlaku. */
  hasItem(itemId) {
    const now = Date.now();
    for (const entry of this.tokens.values()) {
      if (entry.itemId === itemId && entry.expiresAt >= now) return true;
    }
    return false;
  }

  /** Mencabut token milik ucapan yang disembunyikan tim multimedia. */
  revokeItem(itemId) {
    for (const [token, entry] of this.tokens) {
      if (entry.itemId === itemId) this.tokens.delete(token);
    }
  }

  sweep() {
    const now = Date.now();
    for (const [token, entry] of this.tokens) {
      if (entry.expiresAt < now) this.tokens.delete(token);
    }
  }
}
