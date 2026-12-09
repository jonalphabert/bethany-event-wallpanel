import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buatPendeteksi } from '../src/kataKasar/index.js';

const { cek } = buatPendeteksi();

test('mendeteksi kata kasar yang disamarkan', () => {
  const kasar = [
    'anjing lu', '4nj1n9', 'k0nt0l', 'k o n t o l', 'a.n.j.i.n.g', 'kon-tol', 'kon tol nya',
    'anjiiiinggg', 'ANJING', 'ànjíng', 'кοntοl', '𝐤𝐨𝐧𝐭𝐨𝐥', 'ｋｏｎｔｏｌ', 'k​ontol',
    't0l0l', '$hit', 'sh!t', 'f*ck', 'k*nt*l', 'fvck', 'a s u', 'dasar asu lu', '@su', 'taik lo',
    'b@ngs4t', 'j4nc0k', 'ngent0t', 'k.n.t.l', 'memekmu', 'dasarkontol', '🅰🅽🅹🅸🅽🅶', '🇦🇸🇺',
    'p|_|ki', '|<ontol', 'b1tch', 'kampret!!',
    // Sisipan u/i gaya Jawa
    'juaaancooook', 'jiancok', 'jiaaancuuuk', 'ju4nc0k', 'dasar juancok lu', 'buangsat', 'muatamu'
  ];
  for (const t of kasar) assert.ok(cek(t), `seharusnya terdeteksi: ${t}`);
});

test('tidak menandai ucapan Natal yang wajar', () => {
  const wajar = [
    'Selamat Natal dan jingle bells', 'Selamat Natal dan Tahun Baru 2027', 'Tuhan Yesus memberkati',
    'Liburan ke pantai', 'masuk surga', 'asuransi', 'Pak Asun', 'Om Coki', 'cokelat panas',
    'Babi panggang enak', 'Salam dari Tasikmalaya', 'pertolongan Tuhan', 'as roda', 'pass',
    '*Selamat Natal*', '#NatalBethany', 'Jembatan', 'Natal penuh sukacita!!!',
    'kuasa Tuhan', 'suasana Natal', 'menuai berkat', 'tuai', 'Juan', 'Diana', 'puasa', 'biaya', 'juara'
  ];
  for (const t of wajar) assert.equal(cek(t), null, `seharusnya aman: ${t}`);
});

test('kata tambahan dari daftar Desember 2026', () => {
  const kasar = [
    'dasar bangsad', 'b4ngc4t', 'ngentod', 'jembotmu', 'dancuk', 'bujanginam', 'dumbass', 'asswipe',
    'anjink', 'anjai lu', 'njeng', 'bejat', 'kurang ajar', 'ngaceng', 'ancok', 'damput', 'diampot',
    'ndhasmu', 'lambemu', 'cocotmu', 'koplak', 'bodat', 'jampurut', 'faggot', 'wanker', 'douchebag',
    'scumbag', 'pissed off', 'bollocks', 'arsehole', 'goddamn'
  ];
  for (const t of kasar) assert.ok(cek(t), `seharusnya terdeteksi: ${t}`);
  const wajar = [
    'pasar loak', 'tukang loak barang bekas', 'peace pis ya', 'hatur nuhun pisan', 'pisang goreng',
    'arsenal menang', 'kopi lokal', 'dampak positif', 'bejana', 'kurang tidur', 'lambe turah'
  ];
  for (const t of wajar) assert.equal(cek(t), null, `seharusnya aman: ${t}`);
});

test('mendeteksi promosi judi online', () => {
  const judi = [
    'main judol yuk', 'judi online', 'JUDI ONLINE terpercaya', 'situs judi', 'situs slot gacor',
    'slot gacor hari ini', 's l o t g a c o r', 'sl0t g4c0r', 'slot maxwin', 'rtp slot', 'rtpslot live',
    'togel online', 'bandar togel', 'bocoran togel hari ini', 'situsjudionline.com', 'daftarslotgacor88'
  ];
  for (const t of judi) assert.ok(cek(t), `seharusnya terdeteksi: ${t}`);
  const wajar = ['slot waktu ibadah', 'jam slot pelayanan', 'latihan judo', 'online meeting', 'situs gereja'];
  for (const t of wajar) assert.equal(cek(t), null, `seharusnya aman: ${t}`);
});

test('daftar tambahan dan pengecualian', () => {
  const d = buatPendeteksi({ tambahan: ['babi', '*setan*'], pengecualian: ['tai'] });
  assert.equal(d.cek('babi lu'), 'babi');
  assert.equal(d.cek('dasarsetanmu'), 'setan');
  assert.equal(d.cek('Tai'), null);
});
