// Kompres selfie di ponsel sebelum diunggah, supaya unggahan kecil dan cepat
// walaupun sinyal di gedung gereja lemah. Server tetap memproses ulang hasilnya.

const UKURAN = 720;

function muatGambar(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Foto tidak bisa dibaca'));
    };
    img.src = url;
  });
}

const keBlob = (canvas, type, quality) => new Promise((resolve) => canvas.toBlob(resolve, type, quality));

/**
 * Baca foto. Foto kamera 48–50 MP bisa butuh ±200 MB memori bila dibaca penuh,
 * jadi coba dulu baca langsung dalam ukuran kecil (lebar 1440 px, rasio tetap).
 * Orientasi kamera (EXIF) ikut diterapkan. Bila browser tidak mendukung, pakai cara biasa.
 */
async function bacaFoto(file) {
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(file, { imageOrientation: 'from-image', resizeWidth: 1440, resizeQuality: 'high' });
    } catch {
      // Opsi resize belum didukung: coba tanpa resize
    }
    try {
      return await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch {
      // Lanjut ke elemen <img>
    }
  }
  return muatGambar(file);
}

/** Potong persegi di tengah, perkecil ke maks. 720 px, simpan sebagai WebP (JPEG bila WebP tidak didukung). */
export async function kompresFoto(file) {
  const src = await bacaFoto(file);
  const w = src.naturalWidth || src.width;
  const h = src.naturalHeight || src.height;
  if (!w || !h) throw new Error('Foto tidak bisa dibaca');
  const sisi = Math.min(w, h);
  const out = Math.min(UKURAN, sisi);

  const canvas = document.createElement('canvas');
  canvas.width = out;
  canvas.height = out;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, (w - sisi) / 2, (h - sisi) / 2, sisi, sisi, 0, 0, out, out);
  src.close?.();

  let blob = await keBlob(canvas, 'image/webp', 0.78);
  // Safari lama mengembalikan PNG bila tidak bisa membuat WebP
  if (!blob || blob.type !== 'image/webp') blob = await keBlob(canvas, 'image/jpeg', 0.82);
  if (!blob) throw new Error('Foto tidak bisa diproses');
  return blob;
}

/**
 * Unggah ke POST /api/foto dengan progres (fetch belum punya progres unggah).
 * Mengembalikan { promise, abort }; promise selalu resolve:
 * { ok: true, fotoId } atau { ok: false, error, selfieNonaktif } atau { ok: false, aborted: true }.
 */
export function unggahFoto(blob, onProgress) {
  const xhr = new XMLHttpRequest();
  const promise = new Promise((resolve) => {
    xhr.open('POST', '/api/foto');
    xhr.setRequestHeader('Content-Type', blob.type || 'application/octet-stream');
    xhr.timeout = 30000;
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress?.(e.loaded / e.total);
    };
    xhr.onload = () => {
      let data = null;
      try {
        data = JSON.parse(xhr.responseText);
      } catch {
        data = null;
      }
      if (xhr.status >= 200 && xhr.status < 300 && data?.ok) resolve(data);
      else resolve({ ok: false, error: data?.error || 'Foto belum terunggah.', selfieNonaktif: data?.selfieNonaktif === true });
    };
    xhr.onerror = () => resolve({ ok: false, error: 'Koneksi terputus saat mengunggah foto.' });
    xhr.ontimeout = () => resolve({ ok: false, error: 'Unggahan foto terlalu lama.' });
    xhr.onabort = () => resolve({ ok: false, aborted: true });
    xhr.send(blob);
  });
  return { promise, abort: () => xhr.abort() };
}
