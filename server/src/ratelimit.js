/** Pembatas sederhana di memori: paling banyak `max` kejadian per kunci dalam `windowMs`. */
export class RateLimiter {
  constructor(max, windowMs) {
    this.max = max;
    this.windowMs = windowMs;
    this.hits = new Map();
  }

  /** Mencatat satu kejadian. Mengembalikan false bila kunci ini sudah melewati batas. */
  hit(key) {
    const now = Date.now();
    const list = (this.hits.get(key) || []).filter((t) => now - t < this.windowMs);
    if (list.length >= this.max) {
      this.hits.set(key, list);
      return false;
    }
    list.push(now);
    this.hits.set(key, list);
    return true;
  }

  /** Sudah melewati batas? (tanpa mencatat kejadian baru) */
  isLimited(key) {
    const now = Date.now();
    return (this.hits.get(key) || []).filter((t) => now - t < this.windowMs).length >= this.max;
  }

  sweep() {
    const now = Date.now();
    for (const [key, list] of this.hits) {
      const fresh = list.filter((t) => now - t < this.windowMs);
      if (fresh.length) this.hits.set(key, fresh);
      else this.hits.delete(key);
    }
  }
}
