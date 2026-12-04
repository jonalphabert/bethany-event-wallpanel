import fs from 'node:fs';
import { BAGIAN, UTUH } from './daftar.js';

/*
 * Deteksi kata kasar yang tahan penyamaran.
 *
 * Setiap teks diubah menjadi "kerangka" sebelum dicocokkan:
 *  1. NFKC: huruf lebar penuh, huruf matematis (𝐤𝐨𝐧𝐭𝐨𝐥), huruf dalam lingkaran → huruf biasa.
 *  2. Huruf kecil, karakter tak terlihat (zero-width, soft hyphen) dibuang.
 *  3. Tanda diakritik dibuang (ànjíng → anjing), huruf mirip dari Kiril/Yunani diganti (кοntοl → kontol).
 *  4. Angka dan simbol leet diganti (4nj1n9, k0nt0l, $hit, @su).
 *  5. "l" dan "i" disamakan, karena 1 ! | bisa berarti keduanya (t0l0l, k0nt01).
 *  6. Huruf yang diulang dirapatkan (anjiiiing, kkkontoll).
 * Karakter lain (spasi, titik, bintang, emoji, ...) menjadi pemisah antarpotongan.
 *
 * Pencocokan juga menggabungkan potongan yang bersebelahan, sehingga
 * "k o n t o l", "a.n.j.i.n.g", "kon-tol", dan "anj ing" tetap terdeteksi. Gabungan
 * harus pas di awal dan akhir potongan supaya "dan jingle" tidak dianggap "anjing".
 */

const TAK_TERLIHAT = /[­͏؜ᅟᅠ឴឵᠋-᠏​-‏‪-‮⁠-⁯ㅤ︀-️﻿ﾠ]/gu;
const DIAKRITIK = /\p{M}/gu;

const MIRIP = {
  // Kiril
  а: 'a', в: 'b', е: 'e', ё: 'e', з: '3', и: 'u', й: 'u', к: 'k', м: 'm', н: 'h', о: 'o', п: 'n',
  р: 'p', с: 'c', т: 't', у: 'y', х: 'x', ч: '4', ш: 'w', щ: 'w', ь: 'b', ы: 'bi', я: 'r', і: 'i',
  ї: 'i', ј: 'j', ѕ: 's', ԁ: 'd', ԛ: 'q', ԝ: 'w', ү: 'y', һ: 'h', ӏ: 'l',
  // Yunani
  α: 'a', β: 'b', γ: 'y', δ: 'd', ε: 'e', ζ: 'z', η: 'n', θ: 'o', ι: 'i', κ: 'k', λ: 'l', μ: 'u',
  ν: 'v', ξ: 'e', ο: 'o', π: 'n', ρ: 'p', σ: 'o', ς: 's', τ: 't', υ: 'u', φ: 'o', χ: 'x', ψ: 'w',
  ω: 'w',
  // Latin lain
  ı: 'i', ȷ: 'j', ł: 'l', ø: 'o', đ: 'd', ð: 'd', ħ: 'h', ŧ: 't', ß: 'ss', æ: 'ae', œ: 'oe',
  þ: 'p', ƒ: 'f', ɡ: 'g', ɑ: 'a', ɩ: 'i', ʋ: 'u', ʀ: 'r', ʏ: 'y', ᴀ: 'a', ʙ: 'b', ᴄ: 'c',
  ᴅ: 'd', ᴇ: 'e', ғ: 'f', ɢ: 'g', ʜ: 'h', ɪ: 'i', ᴊ: 'j', ᴋ: 'k', ʟ: 'l', ᴍ: 'm', ɴ: 'n',
  ᴏ: 'o', ᴘ: 'p', ǫ: 'q', ꜱ: 's', ᴛ: 't', ᴜ: 'u', ᴠ: 'v', ᴡ: 'w', ᴢ: 'z'
};

const LEET = {
  '4': 'a', '@': 'a', '^': 'a', '8': 'b', '3': 'e', '€': 'e', '6': 'g', '9': 'g',
  '1': 'i', '!': 'i', '|': 'i', '¡': 'i', '0': 'o', '5': 's', '$': 's', '§': 's',
  '7': 't', '+': 't', '¢': 'c', '©': 'c', '®': 'r', 'µ': 'u', '¥': 'y', '×': 'x'
};

// Rangkaian simbol yang membentuk huruf: p|_|ki, |<ontol, \/agina
const RANGKAIAN = [
  ['|_|', 'u'], ['\\/', 'v'], ['|\\|', 'n'], ['/\\', 'a'], ['|<', 'k'], ['|)', 'd'],
  ['()', 'o'], ['[]', 'o'], ['><', 'x']
];

// Bintang dan pagar dipakai untuk menyensor huruf (f*ck, k*nt*l): dibuang, bukan pemisah
const PENYENSOR = /[*#]/g;

// Imbuhan percakapan yang boleh menempel pada kata UTUH
const AWALAN = ['', 'di', 'ke', 'se', 'ng', 'nge', 'me', 'pe'];
const AKHIRAN = ['', 'nya', 'mu', 'ku', 'lu', 'lo', 'loe', 'an', 'in', 'i', 'e', 'kan', 'ny', 'ne', 'ing', 'er', 'ers', 's', 'y'];
// Kata pendek (asu, tai, cok) hanya dengan akhiran yang jelas, tanpa awalan, supaya "Coki" atau "Asun" aman
const AKHIRAN_PENDEK = ['', 'nya', 'mu', 'ku', 'lu', 'lo', 'loe', 'ny', 'ne'];

// Huruf emoji (🅰, 🅐, 🇦) → a–z; tidak ditangani NFKC
function hurufEmoji(cp) {
  for (const awal of [0x1f150, 0x1f170, 0x1f1e6]) {
    if (cp >= awal && cp < awal + 26) return String.fromCharCode(97 + cp - awal);
  }
  return null;
}

function petakan(teks) {
  let out = '';
  for (const [dari, ke] of RANGKAIAN) teks = teks.split(dari).join(ke);
  teks = teks.replace(PENYENSOR, '');
  for (const ch of teks) {
    const cp = ch.codePointAt(0);
    out += hurufEmoji(cp) ?? MIRIP[ch] ?? ch;
  }
  // Kiril/Yunani yang dipetakan ke angka (з → 3) ikut diproses leet
  let hasil = '';
  for (const ch of out) hasil += LEET[ch] ?? ch;
  return hasil;
}

// Huruf mati + u/i + huruf hidup → buang u/i (juancok → jancok). "l" sudah menjadi "i" di kerangka,
// jadi hanya "u" dan "i" asli yang dibuang bila diapit huruf mati dan huruf hidup.
function buangSisipan(s) {
  return rapatkan(s.replace(/([b-df-hj-km-np-tv-z])[ui](?=[aeo])/g, '$1'));
}

function rapatkan(s) {
  return s.replace(/l/g, 'i').replace(/(.)\1+/g, '$1');
}

/** Memecah teks menjadi potongan huruf a–z yang sudah dinormalisasi. */
export function potongan(teks) {
  if (typeof teks !== 'string' || !teks) return [];
  const dasar = teks.normalize('NFKC').toLowerCase().replace(TAK_TERLIHAT, '');
  const tanpaTanda = dasar.normalize('NFD').replace(DIAKRITIK, '').normalize('NFC');
  return (petakan(tanpaTanda).match(/[a-z]+/g) || []).map(rapatkan);
}

/** Kerangka satu kata (untuk daftar kata dan pengecualian). */
export function kerangka(kata) {
  return potongan(kata).join('');
}

function bacaFile(file) {
  if (!file) return [];
  try {
    return fs
      .readFileSync(file, 'utf8')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('#'));
  } catch (err) {
    console.warn(`[kata-kasar] Gagal membaca ${file}: ${err.message}`);
    return [];
  }
}

/**
 * Membuat pendeteksi.
 * - tambahan: baris tambahan; "kata" = kata utuh, "*kata*" = di mana pun di dalam kata.
 * - pengecualian: kata yang tidak boleh dianggap kasar (misalnya nama orang).
 */
export function buatPendeteksi({ tambahan = [], pengecualian = [] } = {}) {
  const bagian = new Map();
  const utuh = new Map();
  const daftar = (peta, kata) => {
    const k = kerangka(kata);
    if (k.length >= 2 && !peta.has(k)) peta.set(k, kata);
  };
  for (const kata of BAGIAN) daftar(bagian, kata);
  for (const kata of UTUH) daftar(utuh, kata);
  for (const baris of tambahan) {
    const m = /^\*(.+)\*$/.exec(baris);
    if (m) daftar(bagian, m[1]);
    else daftar(utuh, baris);
  }
  const aman = new Set(pengecualian.map(kerangka).filter(Boolean));
  const awalan = [...new Set(AWALAN.map((a) => rapatkan(a)))];
  const akhiran = new Set(AKHIRAN.map((a) => rapatkan(a)));
  const akhiranPendek = new Set(AKHIRAN_PENDEK.map((a) => rapatkan(a)));
  const panjangMaks = Math.max(...[...bagian.keys(), ...utuh.keys()].map((k) => k.length)) + 6;

  // Kata dengan imbuhan: awalan + inti + akhiran, inti ada di `peta`
  function cocokImbuhan(s, peta) {
    for (const a of awalan) {
      if (!s.startsWith(a)) continue;
      const sisa = s.slice(a.length);
      for (let n = sisa.length; n >= 2; n--) {
        const akhir = sisa.slice(n);
        if (!akhiran.has(akhir)) continue;
        const inti = sisa.slice(0, n);
        if (!peta.has(inti)) continue;
        if (inti.length <= 3 && (a || !akhiranPendek.has(akhir))) continue;
        return peta.get(inti);
      }
    }
    return null;
  }

  // Pencocokan pada satu deret potongan. `minPanjang`: panjang kerangka minimal kata yang boleh dilaporkan.
  function cari(pot, minPanjang = 0) {
    const cukup = (kata) => kata && kerangka(kata).length >= minPanjang;
    for (let i = 0; i < pot.length; i++) {
      // Satu potongan
      const p = pot[i];
      if (!aman.has(p)) {
        for (const [k, asli] of bagian) if (k.length >= minPanjang && p.includes(k)) return asli;
        const hit = cocokImbuhan(p, utuh);
        if (cukup(hit)) return hit;
      }
      // Gabungan potongan bersebelahan, pas di batas potongan
      let gabung = p;
      let semuaSatuHuruf = p.length === 1;
      for (let j = i + 1; j < pot.length; j++) {
        gabung += pot[j];
        semuaSatuHuruf = semuaSatuHuruf && pot[j].length === 1;
        const s = rapatkan(gabung);
        if (s.length > panjangMaks) break;
        if (aman.has(s)) continue;
        const hitBagian = cocokImbuhan(s, bagian);
        if (cukup(hitBagian)) return hitBagian;
        const hitUtuh = cocokImbuhan(s, utuh);
        // Kata pendek (asu, tai, cok) hanya dari huruf yang dieja satu per satu: "a s u", bukan "a su"
        if (cukup(hitUtuh) && (kerangka(hitUtuh).length > 3 || semuaSatuHuruf)) return hitUtuh;
      }
    }
    return null;
  }

  /** Mengembalikan kata dari daftar yang terdeteksi, atau null. */
  function cek(teks) {
    const pot = potongan(teks);
    const hit = cari(pot);
    if (hit) return hit;
    // Penekanan gaya Jawa menyisipkan "u"/"i" setelah huruf mati: juancok, jiancuk → jancok, jancuk.
    // Dicoba sekali lagi tanpa sisipan itu, hanya untuk kata yang panjangnya lebih dari 3 huruf
    // (supaya "tuai" tidak dianggap "tai").
    const tanpaSisipan = pot.map(buangSisipan);
    if (tanpaSisipan.every((p, i) => p === pot[i])) return null;
    return cari(tanpaSisipan, 4);
  }

  return { cek, jumlah: bagian.size + utuh.size };
}

/** Pendeteksi dari konfigurasi server (BADWORDS_FILE, BADWORDS_ALLOW). */
export function pendeteksiDariConfig(config) {
  const tambahan = bacaFile(config.badwordsFile);
  const pendeteksi = buatPendeteksi({ tambahan, pengecualian: config.badwordsAllow });
  console.log(`[kata-kasar] ${pendeteksi.jumlah} kata dalam daftar${tambahan.length ? ` (${tambahan.length} dari ${config.badwordsFile})` : ''}`);
  return pendeteksi;
}
