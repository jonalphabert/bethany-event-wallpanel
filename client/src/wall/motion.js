// Waktu dan gaya gerak wallpanel, sesuai desain di design/salam-natal/Wall.dc.html

// Giliran kartu: diangkat → diselipkan ke belakang (kartu berikutnya maju) → diam
export const T_ANGKAT = 380;
export const T_SELIP = 450;
export const T_DIAM = 5000;
export const T_PUDAR = 350;

const EASE_NAIK = 'cubic-bezier(0.45, 0, 0.55, 1)';
const EASE_TURUN = 'cubic-bezier(0.22, 0.61, 0.36, 1)';

// Kemiringan berganti kiri–kanan setiap giliran (derajat)
const MIRING_DEPAN = [0, -1.2, 1, -0.8, 1.3, -1];
const MIRING_BELAKANG = [2.6, -3.2, 3.4, -2.4, 3, -3.6];
const MIRING_DASAR = [-2.2, 2.8, -3, 2.4, -2.6, 3.2];
const miring = (list, t) => list[t % list.length];
const posDepan = (t) => `translateY(0px) scale(1) rotate(${miring(MIRING_DEPAN, t)}deg)`;
const posBelakang = (t) => `translateY(26px) scale(0.95) rotate(${miring(MIRING_BELAKANG, t)}deg)`;
const posAngkat = (t) => `translateY(-760px) scale(1) rotate(${miring(MIRING_BELAKANG, t + 1) * 0.8}deg)`;
const posDasar = (t) => `translateY(50px) scale(0.9) rotate(${miring(MIRING_DASAR, t)}deg)`;

const CARD_BASE = {
  position: 'absolute', top: 0, left: 0, width: '100%', height: '100%',
  transformOrigin: '50% 100%', willChange: 'transform, opacity, filter'
};

function look(pos, z, dim, opacity, transition) {
  return { ...CARD_BASE, transform: pos, zIndex: z, filter: dim ? 'brightness(0.92)' : 'brightness(1)', opacity, transition };
}

export function cardStyle(role, phase, reduced, t) {
  const depan = role === 'front';
  if (!reduced) {
    if (phase === 'lift') return depan ? look(posAngkat(t), 3, false, 1, `transform ${T_ANGKAT}ms ${EASE_NAIK}`) : look(posBelakang(t), 2, true, 1, 'none');
    if (phase === 'tuck') {
      const tr = `transform ${T_SELIP}ms ${EASE_TURUN}, filter ${T_SELIP}ms ease`;
      return depan ? look(posBelakang(t), 1, true, 1, tr) : look(posDepan(t), 2, false, 1, tr);
    }
  } else {
    // Reduced motion: hanya memudar, tanpa gerak
    if (phase === 'lift') return depan ? look(posDepan(t), 3, false, 0, `opacity ${T_PUDAR}ms ease-in`) : look(posDepan(t + 1), 2, false, 0, 'none');
    if (phase === 'tuck') return depan ? look(posBelakang(t), 1, true, 1, 'none') : look(posDepan(t), 2, false, 1, `opacity ${T_SELIP}ms ease-out`);
  }
  return depan ? look(posDepan(t), 3, false, 1, 'none') : look(posBelakang(t), 2, true, 1, 'none');
}

export function deepStyle(phase, reduced, t) {
  return {
    position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', zIndex: 0,
    transformOrigin: '50% 100%', transform: posDasar(t),
    background: '#E3D2B0', borderRadius: '6px', boxShadow: '0 20px 50px rgba(0, 0, 0, 0.3)',
    transition: phase === 'tuck' && !reduced ? `transform ${T_SELIP}ms ${EASE_TURUN}` : 'none'
  };
}

// ---------- Efek "Ramaikan layar" ----------

export const EFEK_LABEL = {
  confetti: 'mengirim confetti',
  bintang: 'mengirim hujan bintang',
  lonceng: 'membunyikan lonceng',
  kembangapi: 'menyalakan kembang api',
  lilin: 'menyalakan lilin'
};

// Lama efek aktif di layar (ms): partikel terus keluar sampai partikel terakhir hilang
export const FX_AKTIF = 3000;
// Lini waktu satu efek (ms sejak muncul): boneka naik, efek aktif FX_AKTIF ms, lalu boneka turun
const T_LEDAK = 560;
export const FX_TIMELINE = { naik: 40, ledak: T_LEDAK, turun: T_LEDAK + FX_AKTIF, selesai: T_LEDAK + FX_AKTIF + 500 };

const WARNA_CONFETTI = ['#D6B779', '#B5485F', '#FFF5E3', '#7FC4A4', '#E8C9D0'];
const EASE_TERBANG = 'cubic-bezier(0.12, 0.7, 0.3, 1)';
const rand = (a, b) => a + Math.random() * (b - a);

// delay: kapan partikel mulai (ms sejak ledak); fly: lama terbang;
// fadeAt / fade: kapan mulai memudar (relatif ke delay) dan berapa lama
function part(kind, w, h, color, dx, dy, rot, extra = {}) {
  return {
    kind, w, h, color, x0: 0, y0: 0, dx, dy, rot, round: false,
    delay: 0, fly: 1300, ease: EASE_TERBANG, fadeAt: 600, fade: 600, ...extra
  };
}

// Waktu mulai tiap gelombang, dibagi rata supaya gelombang terakhir selesai tepat di akhir FX_AKTIF
function waves(count, life) {
  const last = Math.max(0, FX_AKTIF - life);
  return Array.from({ length: count }, (_, i) => (count === 1 ? 0 : Math.round((last * i) / (count - 1))));
}

export function makeParts(type) {
  const out = [];
  if (type === 'kembangapi') {
    // Tiga kembang api berurutan: roket naik 500ms, lalu percikan menyebar dan pudar (total 1500ms)
    waves(3, 1500).forEach((d, k) => {
      const rx = [-50, 40, -10][k] ?? 0;
      const ry = -rand(340, 400);
      out.push(part('roket', 6, 24, '#F2DDA8', rx, ry, 0, {
        round: true, delay: d, fly: 500, ease: 'cubic-bezier(0.2, 0.6, 0.4, 1)', fadeAt: 480, fade: 120
      }));
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2;
        const r = rand(90, 140);
        const s = rand(8, 13);
        out.push(part('percik', s, s, ['#D6B779', '#FFF5E3', '#E8C9D0'][i % 3], Math.cos(a) * r, Math.sin(a) * r, 0, {
          x0: rx, y0: ry, round: true, delay: d + 500, fly: 900, ease: 'cubic-bezier(0.1, 0.8, 0.3, 1)', fadeAt: 200, fade: 800
        }));
      }
    });
    return out;
  }
  if (type === 'lilin') {
    // Cahaya naik satu per satu sepanjang FX_AKTIF
    const n = 18;
    const life = 1300;
    for (let i = 0; i < n; i++) {
      const g = rand(8, 14);
      out.push(part('cahaya', g, g, i % 2 ? '#F2DDA8' : '#D6B779', rand(-70, 70), rand(-420, -220), 0, {
        round: true, delay: Math.round(((FX_AKTIF - life) * i) / (n - 1)), fly: life,
        ease: 'cubic-bezier(0.2, 0.6, 0.4, 1)', fadeAt: 500, fade: 800
      }));
    }
    return out;
  }
  // Confetti, hujan bintang, lonceng: tiga semburan berurutan
  const n = type === 'confetti' ? 16 : type === 'bintang' ? 10 : 7;
  waves(3, 1200).forEach((d) => {
    for (let i = 0; i < n; i++) {
      let w;
      let h;
      let color;
      if (type === 'confetti') { w = rand(10, 18); h = rand(6, 10); color = WARNA_CONFETTI[i % WARNA_CONFETTI.length]; }
      else if (type === 'bintang') { w = h = rand(18, 34); color = i % 3 ? '#D6B779' : '#FFF5E3'; }
      else { w = h = rand(22, 32); color = '#D6B779'; }
      out.push(part(type, w, h, color, rand(-120, 120), rand(-440, -200), rand(-600, 600), {
        delay: d + Math.round(rand(0, 150))
      }));
    }
  });
  return out;
}

// Cara boneka muncul, dipilih acak setiap efek: dari bawah, miring dari samping, atau turun dari atas
const ARAH = ['bawah', 'bawah', 'bawah', 'miring', 'miring', 'atas', 'atas'];

function pilihArah(type) {
  const arah = ARAH[Math.floor(Math.random() * ARAH.length)];
  // Cahaya lilin seharusnya naik, jadi lilin tidak turun dari atas
  return type === 'lilin' && arah === 'atas' ? 'bawah' : arah;
}

/**
 * Geometri satu efek di panggung 1920 × 1080. Boneka dan partikel digambar dalam
 * bingkai lokal yang berpangkal di (ax, ay) dan diputar `angle` derajat: arah "atas" lokal
 * adalah arah boneka menghadap, dan `hide` adalah jarak geser keluar layar sepanjang
 * arah "bawah" lokal. Label nama tidak ikut diputar dan selalu berada di area sisi.
 */
function geometri(arah, kiri) {
  const tagX = kiri ? 155 : 1765;
  if (arah === 'miring') {
    // Condong masuk dari tepi kiri/kanan layar, seperti orang yang mengintip miring
    const ay = rand(560, 760);
    const sudut = rand(32, 42);
    return { ax: kiri ? 18 : 1902, ay, angle: kiri ? sudut : -sudut, flip: false, hide: 300, reach: 0.75, tagX, tagY: ay + 64, tagAnchor: 'top' };
  }
  if (arah === 'atas') {
    // Turun bergantung pada tali; bingkai diputar 180° (semburan jatuh ke bawah), boneka tetap tegak
    const ay = 64;
    return { ax: kiri ? rand(110, 200) : rand(1720, 1810), ay, angle: 180, flip: true, hide: 240, reach: 0.9, tagX, tagY: ay + 150, tagAnchor: 'top' };
  }
  return { ax: kiri ? rand(108, 202) : rand(1728, 1816), ay: 1086, angle: 0, flip: false, hide: 170, reach: 1, tagX, tagY: 930, tagAnchor: 'bottom' };
}

export const ARAH_EFEK = ['bawah', 'miring', 'atas'];

export function makeFx(cmd, side, id, phase = 'awal') {
  // cmd.arah hanya dipakai untuk uji tampilan (/wall?arah=…); dari server selalu acak
  const arah = ARAH_EFEK.includes(cmd.arah) ? cmd.arah : pilihArah(cmd.type);
  return {
    id,
    type: cmd.type,
    name: cmd.name,
    side,
    arah,
    ...geometri(arah, side === 'kiri'),
    char: Math.random() < 0.5 ? 'bulat' : 'segitiga',
    phase,
    parts: makeParts(cmd.type)
  };
}

/** Gaya boneka, label nama, dan partikel untuk satu efek pada fasenya sekarang. */
export function fxStyles(e, reduced) {
  const ph = e.phase;
  const up = ph === 'naik' || ph === 'ledak';
  const tagOn = ph === 'ledak';
  let charTr = 'none';
  if (ph === 'naik') charTr = reduced ? 'opacity 400ms ease' : 'transform 520ms cubic-bezier(0.34, 1.56, 0.64, 1)';
  if (ph === 'turun') charTr = reduced ? 'opacity 400ms ease' : 'transform 420ms cubic-bezier(0.5, 0, 0.75, 0)';

  const geser = reduced ? '' : up ? 'translateY(0px)' : `translateY(${e.hide}px)`;
  const tegak = e.flip ? 'rotate(180deg)' : '';
  const tagBase = `translate(-50%, ${e.tagAnchor === 'bottom' ? '-100%' : '0%'})`;
  const r = e.reach;

  return {
    // Bingkai lokal: pangkal boneka di (ax, ay), diputar sesuai arah muncul
    group: {
      position: 'absolute', left: `${e.ax}px`, top: `${e.ay}px`, width: 0, height: 0,
      transform: `rotate(${e.angle}deg)`
    },
    char: {
      position: 'absolute', left: '-60px', top: '-124px', width: '120px', height: '130px',
      transform: `${geser} ${tegak}`.trim() || 'none',
      opacity: reduced ? (up ? 1 : 0) : 1,
      transition: charTr
    },
    tag: {
      position: 'absolute', left: `${e.tagX}px`, top: `${e.tagY}px`, width: 'max-content', maxWidth: '270px',
      transformOrigin: e.tagAnchor === 'bottom' ? '50% 100%' : '50% 0%',
      opacity: tagOn ? 1 : 0,
      transform: tagOn || reduced ? `${tagBase} translateY(0px) scale(1)` : `${tagBase} translateY(16px) scale(0.85)`,
      transition: 'opacity 300ms ease 150ms, transform 360ms cubic-bezier(0.34, 1.56, 0.64, 1) 150ms'
    },
    // Partikel hanya ada selama fase ledak; tiap partikel dianimasikan oleh keyframe fx-terbang dan fx-pudar (styles.css)
    parts: reduced || ph !== 'ledak' ? [] : e.parts.map((p) => {
      const isIcon = p.kind === 'bintang' || p.kind === 'lonceng';
      const glow = p.kind === 'percik' || p.kind === 'cahaya' || p.kind === 'roket';
      return {
        kind: p.kind,
        color: p.color,
        style: {
          position: 'absolute',
          left: `${p.x0 * r - p.w / 2}px`,
          top: `${-126 + p.y0 * r}px`,
          width: `${p.w}px`,
          height: `${p.h}px`,
          borderRadius: p.round ? '999px' : '2px',
          background: isIcon ? 'transparent' : p.color,
          boxShadow: glow ? `0 0 14px ${p.color}` : 'none',
          '--dx': `${p.dx * r}px`,
          '--dy': `${p.dy * r}px`,
          '--rot': `${p.rot}deg`,
          animation: `fx-terbang ${p.fly}ms ${p.ease} ${p.delay}ms both, fx-pudar ${p.fade}ms ease-in ${p.delay + p.fadeAt}ms both`
        }
      };
    })
  };
}
