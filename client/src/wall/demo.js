// Data contoh untuk /wall?demo=1 (tanpa server)

// Gambar pengganti selfie (siluet), supaya kartu berfoto bisa dicoba tanpa server
const DEMO_FOTO = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300"><rect width="300" height="300" fill="#E7D3AE"/><circle cx="150" cy="118" r="52" fill="#B9965D"/><path d="M44 300 C52 210 248 210 256 300 Z" fill="#B9965D"/></svg>'
)}`;

export const DEMO_KOLEKSI = [
  { id: 'd1', ucapan: 'Kiranya damai Kristus memenuhi rumah kita dan menyertai setiap langkah di tahun yang baru.', nama: 'Keluarga Daniel' },
  { id: 'd2', ucapan: 'Terima kasih untuk setiap pelayan yang setia. Tuhan memberkati pelayanan kita bersama.', nama: 'Ibu Ruth Simanjuntak', foto: DEMO_FOTO },
  { id: 'd3', ucapan: 'Selamat Natal, jemaat terkasih! Kasih-Nya lahir untuk kita semua.', nama: 'Persekutuan Pemuda' },
  { id: 'd4', ucapan: 'Semoga sukacita Natal menguatkan setiap saudara yang sedang bergumul.', nama: 'Bapak Yohanes' }
];

export const DEMO_MASUK = [
  { at: 9000, items: [
    { id: 'd5', ucapan: 'Imanuel, Allah beserta kita. Selamat Natal untuk semua keluarga!', nama: 'Sekolah Minggu Kelas 3' },
    { id: 'd6', ucapan: 'Damai di bumi, sukacita di hati. Tuhan Yesus memberkati.', nama: 'Keluarga Tobing' }
  ] },
  { at: 40000, items: [
    { id: 'd7', ucapan: 'Terang-Nya bersinar di tengah kita. Selamat Natal dan Tahun Baru!', nama: 'Oma Lena' }
  ] }
];

export const DEMO_EFEK = [
  { at: 3500, type: 'confetti', name: 'Keluarga Daniel' },
  { at: 5000, type: 'bintang', name: 'Ibu Ruth Simanjuntak' },
  { at: 8500, type: 'kembangapi', name: 'Persekutuan Pemuda' },
  { at: 10000, type: 'lilin', name: 'Bapak Yohanes' },
  { at: 13000, type: 'lonceng', name: 'Sekolah Minggu Kelas 3' },
  { at: 15000, type: 'confetti', name: 'Keluarga Tobing' }
];
