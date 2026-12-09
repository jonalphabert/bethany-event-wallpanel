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
  'tolol', 'kampret', 'bangke', 'bencong', 'bangsad', 'bangcat', 'ngentod', 'jembot',
  // Jawa
  'jancok', 'jancuk', 'dancok', 'dancuk', 'diancuk', 'jancik', 'bajilak',
  // Sunda
  'belegug', 'kehed',
  // Batak
  'bujanginam',
  // Inggris
  'fuck', 'shit', 'bitch', 'asshole', 'bastard', 'pussy', 'cunt', 'whore', 'nigger', 'nigga',
  'porn', 'dickhead', 'motherfucker', 'dumbass', 'asswipe',
  // Promosi judi online
  'slotgacor', 'rtpslot', 'togelonline', 'bandartogel', 'situsjudionline'
];

export const UTUH = [
  // Indonesia (termasuk singkatan dan bentuk tanpa huruf hidup)
  'anjir', 'anjay', 'anjg', 'anjim', 'njir', 'njing', 'anying', 'ajg', 'anj', 'bgst', 'bngst',
  'kntl', 'kontl', 'mmk', 'ngntd', 'ngentd', 'ngtd', 'entot', 'ewe', 'jmbt', 'tai', 'taik',
  'tahi', 'eek', 'itil', 'peler', 'titit', 'toket', 'tetek', 'coli', 'sange', 'perek', 'banci',
  'bego', 'idiot', 'monyet', 'kunyuk', 'sialan', 'laknat', 'bedebah', 'puki', 'pantek', 'cabul',
  'gblk', 'tll', 'bgsd', 'anjink', 'anjig', 'anjai', 'ajig', 'njeng', 'bejat', 'kurangajar',
  'ngaceng',
  // Jawa
  'asu', 'cok', 'cuk', 'jnck', 'ndasmu', 'matamu', 'raimu', 'taek', 'telek',
  'celeng', 'ancok', 'ancuk', 'damput', 'dampot', 'diamput', 'diampot', 'ndhasmu', 'lambemu',
  'bathukmu', 'cangkemu', 'cocotmu',
  // Sunda
  'koplok', 'koplak',
  // Batak ("loak" sengaja tidak dimasukkan: bentrok dengan "pasar loak")
  'bodat', 'heang', 'jampurut', 'jappurut',
  // Inggris ("piss" sengaja tidak dimasukkan: kerangkanya "pis", bentrok dengan "pis" = peace)
  'fck', 'fuk', 'fvck', 'fking', 'wtf', 'stfu', 'sht', 'btch', 'dick', 'cock', 'slut', 'porno',
  'horny', 'penis', 'vagina', 'fag', 'faggot', 'twat', 'wank', 'wanker', 'jackass', 'prick',
  'douchebag', 'douche', 'scumbag', 'crap', 'pissed', 'bollocks', 'arse', 'arsehole', 'retarded',
  'goddamn',
  // Promosi judi online (frasa ditulis rapat; "judi online" dan "situs slot" tetap terdeteksi)
  'judol', 'judionline', 'situsjudi', 'slotonline', 'slotmaxwin', 'situsslot', 'bocorantogel'
];
