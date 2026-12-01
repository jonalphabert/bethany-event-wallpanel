import { createHash, randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

// id foto = SHA-256 dari isi file hasil proses, jadi isi sebuah URL foto tidak pernah berubah
export const FOTO_ID = /^[a-f0-9]{64}$/;
// Ukuran foto di kartu wall (persegi)
export const FOTO_UKURAN = 512;

/**
 * Penyimpanan foto selfie di disk.
 * Setiap unggahan diproses ulang di server (jangan percaya kiriman ponsel):
 * diputar sesuai orientasi kamera, dipotong persegi 512 px, disimpan sebagai WebP.
 * Metadata EXIF (termasuk lokasi GPS) tidak ikut tersimpan.
 */
export class FotoStore {
  constructor(dir, uploadTtlMs) {
    this.dir = dir;
    this.uploadTtlMs = uploadTtlMs;
    // Unggahan yang belum dikirim bersama ucapan: id → waktu unggah
    this.uploads = new Map();
  }

  async init() {
    await fs.mkdir(this.dir, { recursive: true });
  }

  file(id) {
    return path.join(this.dir, `${id}.webp`);
  }

  url(id) {
    return `/foto/${id}.webp`;
  }

  exists(id) {
    return typeof id === 'string' && FOTO_ID.test(id) && existsSync(this.file(id));
  }

  /** Memproses dan menyimpan gambar. Melempar galat bila buffer bukan gambar yang didukung. */
  async simpan(buffer) {
    const out = await sharp(buffer, { limitInputPixels: 50_000_000, failOn: 'error' })
      .rotate()
      .resize(FOTO_UKURAN, FOTO_UKURAN, { fit: 'cover', position: 'centre' })
      .webp({ quality: 72 })
      .toBuffer();
    const id = createHash('sha256').update(out).digest('hex');
    const target = this.file(id);
    if (!existsSync(target)) {
      const tmp = `${target}.${randomUUID()}.tmp`;
      await fs.writeFile(tmp, out);
      await fs.rename(tmp, target);
    }
    this.uploads.set(id, Date.now());
    return { id, bytes: out.length };
  }

  /** Foto sudah menjadi bagian ucapan: selanjutnya dijaga oleh data ucapan, bukan masa unggah. */
  lepas(id) {
    this.uploads.delete(id);
  }

  /**
   * Menghapus file foto yang tidak dipakai lagi.
   * `keep`: id foto yang masih dirujuk ucapan. Unggahan yang belum kedaluwarsa juga dipertahankan.
   */
  async bersihkan(keep = new Set()) {
    const now = Date.now();
    for (const [id, t] of this.uploads) {
      if (now - t > this.uploadTtlMs) this.uploads.delete(id);
      else keep.add(id);
    }
    let names;
    try {
      names = await fs.readdir(this.dir);
    } catch {
      return 0;
    }
    let removed = 0;
    for (const name of names) {
      const id = name.endsWith('.webp') ? name.slice(0, -5) : null;
      if (id && FOTO_ID.test(id) && !keep.has(id)) {
        await fs.rm(path.join(this.dir, name), { force: true });
        removed++;
      }
    }
    return removed;
  }
}
