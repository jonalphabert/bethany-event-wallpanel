import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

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
      if (Array.isArray(parsed)) this.items = parsed;
    } catch (err) {
      if (err.code !== 'ENOENT') console.warn('[store] Gagal membaca data:', err.message);
    }
  }

  list() {
    return this.items;
  }

  add({ nama, ucapan }) {
    const item = { id: randomUUID(), nama, ucapan, createdAt: new Date().toISOString() };
    this.items.push(item);
    this.scheduleSave();
    return item;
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

/** Token efek sekali pakai: satu ucapan = satu efek di layar. */
export class EffectTokens {
  constructor(ttlMs) {
    this.ttlMs = ttlMs;
    this.tokens = new Map();
  }

  issue(nama) {
    this.sweep();
    const token = randomUUID();
    this.tokens.set(token, { nama, expiresAt: Date.now() + this.ttlMs });
    return token;
  }

  /** Mengembalikan nama pengirim dan menghapus token, atau null bila tidak berlaku. */
  consume(token) {
    const entry = typeof token === 'string' ? this.tokens.get(token) : undefined;
    if (!entry) return null;
    this.tokens.delete(token);
    if (entry.expiresAt < Date.now()) return null;
    return entry.nama;
  }

  sweep() {
    const now = Date.now();
    for (const [token, entry] of this.tokens) {
      if (entry.expiresAt < now) this.tokens.delete(token);
    }
  }
}
