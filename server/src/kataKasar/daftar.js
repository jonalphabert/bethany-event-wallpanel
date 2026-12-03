/**
 * Daftar bawaan kata kasar (Indonesia, Jawa, Sunda, Batak/Melayu, Inggris).
 * Tulis dalam bentuk biasa; penyamaran (huruf diulang, angka, simbol, spasi) ditangani normalisasi.
 *
 * BAGIAN: terdeteksi di mana pun di dalam sebuah kata, misalnya "dasarkontolmu".
 *   Hanya untuk kata yang hampir tidak pernah menjadi bagian kata yang wajar.
 * UTUH: hanya terdeteksi sebagai kata utuh, boleh dengan imbuhan percakapan
 *   (di-, ke-, nge-, -nya, -mu, -lu, -in, ...). Untuk kata pendek atau yang
 *   juga menjadi bagian kata wajar, misalnya "tai" (pantai) dan "asu" (masuk).
 *
 * Sengaja tidak dimasukkan karena terlalu sering dipakai wajar di acara Natal:
 * "babi" (babi panggang), "setan", "iblis", "bodoh", "gila". Tambahkan lewat
 * BADWORDS_FILE bila perlu.
 */
export const BAGIAN = [
  // Indonesia
  'anjing', 'anjeng', 'anjrit', 'anjrot', 'bajingan', 'bangsat', 'brengsek', 'keparat',
  'kontol', 'memek', 'ngentot', 'ngewe', 'jembut', 'pepek', 'pukimak', 'cukimai', 'kimak',
  'lonte', 'pelacur', 'sundal', 'jablay', 'bokep', 'colmek', 'sepong', 'goblok', 'goblog',
  'tolol', 'kampret', 'bangke', 'bencong',
  // Jawa
  'jancok', 'jancuk', 'dancok', 'diancuk', 'jancik', 'bajilak',
  // Sunda
  'belegug', 'kehed',
  // Inggris
  'fuck', 'shit', 'bitch', 'asshole', 'bastard', 'pussy', 'cunt', 'whore', 'nigger', 'nigga',
  'porn', 'dickhead', 'motherfucker'
];

export const UTUH = [
  // Indonesia (termasuk singkatan dan bentuk tanpa huruf hidup)
  'anjir', 'anjay', 'anjg', 'anjim', 'njir', 'njing', 'anying', 'ajg', 'anj', 'bgst', 'bngst',
  'kntl', 'kontl', 'mmk', 'ngntd', 'ngentd', 'ngtd', 'entot', 'ewe', 'jmbt', 'tai', 'taik',
  'tahi', 'eek', 'itil', 'peler', 'titit', 'toket', 'tetek', 'coli', 'sange', 'perek', 'banci',
  'bego', 'idiot', 'monyet', 'kunyuk', 'sialan', 'laknat', 'bedebah', 'puki', 'pantek', 'cabul',
  'gblk', 'tll', 'bgsd',
  // Jawa
  'asu', 'cok', 'cuk', 'jnck', 'ndasmu', 'matamu', 'raimu', 'taek', 'telek',
  'celeng',
  // Inggris
  'fck', 'fuk', 'fvck', 'fking', 'wtf', 'stfu', 'sht', 'btch', 'dick', 'cock', 'slut', 'porno',
  'horny', 'penis', 'vagina'
];
