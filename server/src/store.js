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

  issue(nama) {
    this.sweep();
    const token = randomUUID();
    this.tokens.set(token, { nama, expiresAt: Date.now() + this.ttlMs, lastUsedAt: 0 });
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

  sweep() {
    const now = Date.now();
    for (const [token, entry] of this.tokens) {
      if (entry.expiresAt < now) this.tokens.delete(token);
    }
  }
}
