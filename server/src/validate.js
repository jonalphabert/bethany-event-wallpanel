// Buang karakter kontrol dan rapikan spasi berlebih
function clean(value) {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function validateUcapan(payload, limits) {
  const nama = clean(payload?.nama);
  const ucapan = clean(payload?.ucapan);
  if (!nama) return { error: 'Isi nama terlebih dahulu.' };
  if (!ucapan) return { error: 'Tulis ucapanmu terlebih dahulu.' };
  if ([...nama].length > limits.nama) return { error: `Nama maksimal ${limits.nama} karakter.` };
  if ([...ucapan].length > limits.ucapan) return { error: `Ucapan maksimal ${limits.ucapan} karakter.` };
  return { value: { nama, ucapan } };
}
