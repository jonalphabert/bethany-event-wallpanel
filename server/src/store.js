import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

/**
 * Status ucapan:
 * - tampil: ada di koleksi wall
 * - menunggu: membawa selfie, menunggu keputusan tim multimedia
 * - disembunyikan: ditolak tim multimedia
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
    this.items = [];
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
  }

  get(id) {
    return this.items.find((it) => it.id === id) || null;
  }

  /** Ucapan yang tampil di wall, sesuai urutan masuk. */
  visible() {
    return this.items.filter((it) => it.status === 'tampil');
  }

  /** Ucapan berfoto yang menunggu keputusan, yang terlama lebih dulu. */
  pending() {
    return this.items.filter((it) => it.status === 'menunggu');
  }

  /** Keputusan moderasi terbaru, yang terbaru lebih dulu. */
  recentDecisions(limit) {
    return this.items
      .filter((it) => it.keputusan && it.diputuskanPada)
      .sort((a, b) => b.diputuskanPada.localeCompare(a.diputuskanPada))
      .slice(0, limit);
  }

  counts() {
    const c = { tampil: 0, menunggu: 0, disembunyikan: 0 };
    for (const it of this.items) c[it.status] = (c[it.status] || 0) + 1;
    return c;
  }

  add({ nama, ucapan, foto = null }) {
    const item = {
      id: randomUUID(),
      nama,
      ucapan,
      foto,
      status: foto ? 'menunggu' : 'tampil',
      createdAt: new Date().toISOString()
    };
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
    if (item.foto && !fotoMasihAda(item.foto)) item.foto = null;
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
   * Hasil: { nama } bila boleh, { expired: true } bila token tidak berlaku,
   * atau { retryInMs } bila masih dalam masa cooldown.
   */
  use(token) {
    const entry = typeof token === 'string' ? this.tokens.get(token) : undefined;
    const now = Date.now();
    if (!entry || entry.expiresAt < now) {
      if (entry) this.tokens.delete(token);
      return { expired: true };
    }
    const wait = entry.lastUsedAt + this.cooldownMs - now;
    if (wait > 0) return { retryInMs: wait };
    entry.lastUsedAt = now;
    return { nama: entry.nama };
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
