import { Component, useEffect, useState } from 'react';
import { PineCorner, Star, STAR_POINTS } from '../components/Ornaments.jsx';
import { emitWithAck, getSocket } from '../socket.js';
import { DEMO_EFEK, DEMO_KOLEKSI, DEMO_MASUK } from '../wall/demo.js';
import {
  cardStyle, deepStyle, EFEK_LABEL, FX_TIMELINE, fxStyles, makeFx,
  T_ANGKAT, T_DIAM, T_PUDAR, T_SELIP
} from '../wall/motion.js';

const STAGE_W = 1920;
const STAGE_H = 1080;

const LABEL_FASE = { hold: 'Diam', lift: 'Diangkat', tuck: 'Diselipkan ke belakang', idle: 'Menunggu ucapan berikutnya' };

/** Halaman /wall: panggung 1920 × 1080 yang diskalakan agar pas di layar mana pun. */
export default function Wall() {
  const [scale, setScale] = useState(1);
  const params = new URLSearchParams(window.location.search);
  const demo = params.has('demo');
  const debug = params.has('debug');
  // Uji tampilan: paksa semua boneka efek muncul dari satu arah (bawah | miring | atas)
  const arah = params.get('arah');

  useEffect(() => {
    document.title = 'Wallpanel Salam Natal';
    const fit = () => setScale(Math.min(window.innerWidth / STAGE_W, window.innerHeight / STAGE_H));
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);

  return (
    <div className="wall-viewport">
      <div className="wall-stage" style={{ transform: `translate(-50%, -50%) scale(${scale})` }}>
        <WallStage demo={demo} debug={debug} arah={arah} />
      </div>
    </div>
  );
}

class WallStage extends Component {
  state = {
    collection: [],
    pending: [],
    cursor: 0,
    slots: [null, null],
    front: 0,
    phase: 'idle',
    turn: 0,
    effects: [],
    reduced: false
  };

  timers = new Set();
  fxQueue = [];
  busy = { kiri: false, kanan: false };
  fxId = 0;
  loaded = false;
  holdTimer = null;
  // Foto yang sudah diunduh: url → Image (browser menyimpannya di cache karena immutable)
  preloaded = new Map();

  componentDidMount() {
    // React StrictMode memasang ulang komponen di development: mulai dari keadaan bersih
    this.mounted = true;
    this.loaded = false;
    this.fxQueue = [];
    this.busy = { kiri: false, kanan: false };
    this.holdTimer = null;
    if (this.state.effects.length) this.setState({ effects: [] });
    this.mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    if (this.mq) {
      this.onMq = () => this.setState({ reduced: this.mq.matches });
      this.onMq();
      this.mq.addEventListener?.('change', this.onMq);
    }

    if (this.props.demo) {
      this.load(DEMO_KOLEKSI);
      DEMO_MASUK.forEach((b) => this.later(b.at, () => this.receive(b.items)));
      DEMO_EFEK.forEach((d) => this.later(d.at, () => this.triggerEffect(d)));
      return;
    }

    this.socket = getSocket();
    this.onConnect = async () => {
      const res = await emitWithAck('wall:gabung');
      if (this.mounted && res.ok) this.sync(res.ucapan || []);
    };
    this.onUcapan = (item) => this.receive([item]);
    this.onHapus = (d) => d?.id && this.remove(d.id);
    this.onEfek = (cmd) => this.triggerEffect(cmd);
    this.socket.on('connect', this.onConnect);
    this.socket.on('ucapan:baru', this.onUcapan);
    this.socket.on('ucapan:hapus', this.onHapus);
    this.socket.on('efek', this.onEfek);
    if (this.socket.connected) this.onConnect();
  }

  componentWillUnmount() {
    this.mounted = false;
    this.timers.forEach(clearTimeout);
    this.timers.clear();
    this.mq?.removeEventListener?.('change', this.onMq);
    if (this.socket) {
      this.socket.off('connect', this.onConnect);
      this.socket.off('ucapan:baru', this.onUcapan);
      this.socket.off('ucapan:hapus', this.onHapus);
      this.socket.off('efek', this.onEfek);
    }
  }

  later(ms, fn) {
    const id = setTimeout(() => {
      this.timers.delete(id);
      if (this.mounted) fn();
    }, ms);
    this.timers.add(id);
    return id;
  }

  scheduleNext() {
    this.holdTimer = this.later(T_DIAM, () => {
      this.holdTimer = null;
      this.advance();
    });
  }

  cancelHold() {
    if (!this.holdTimer) return;
    clearTimeout(this.holdTimer);
    this.timers.delete(this.holdTimer);
    this.holdTimer = null;
  }

  /** Unduh dan decode foto lebih dulu, supaya sudah siap saat kartunya mendapat giliran. */
  preload(items) {
    const jobs = items
      .filter((m) => m.foto)
      .map((m) => {
        let img = this.preloaded.get(m.foto);
        if (!img) {
          img = new Image();
          img.decoding = 'async';
          img.src = m.foto;
          this.preloaded.set(m.foto, img);
        }
        return img.decode ? img.decode().catch(() => {}) : Promise.resolve();
      });
    return Promise.all(jobs);
  }

  // ---------- Koleksi dan antrean ucapan ----------

  load(list) {
    this.loaded = true;
    this.preload(list);
    this.setState({ collection: list, pending: [], cursor: 0, slots: [list[0] || null, null], front: 0, phase: 'hold' });
    this.scheduleNext();
  }

  /** Dipanggil setiap kali tersambung (termasuk setelah koneksi putus). */
  sync(list) {
    if (!this.loaded) {
      this.load(list);
      return;
    }
    // Ucapan yang ditarik moderator selama terputus ikut dihapus
    const ids = new Set(list.map((m) => m.id));
    this.state.collection.filter((m) => !ids.has(m.id)).forEach((m) => this.remove(m.id));
    // Ucapan yang masuk selama terputus diperlakukan sebagai pesan baru
    const known = new Set(this.state.collection.map((m) => m.id));
    const missed = list.filter((m) => !known.has(m.id));
    if (missed.length) this.receive(missed);
  }

  receive(items) {
    const ready = this.preload(items);
    this.setState(
      (s) => {
        const known = new Set(s.collection.map((m) => m.id));
        const fresh = items.filter((m) => !known.has(m.id));
        return { collection: s.collection.concat(fresh), pending: s.pending.concat(fresh) };
      },
      () => {
        if (this.state.phase !== 'idle') return;
        // Wall sedang diam: tunggu foto siap (paling lama 1,5 detik) sebelum berganti kartu
        const timeout = new Promise((r) => setTimeout(r, 1500));
        Promise.race([ready, timeout]).then(() => {
          if (this.mounted && this.state.phase === 'idle') this.advance();
        });
      }
    );
  }

  /** Ucapan ditarik moderator (keputusan dibatalkan). */
  remove(id) {
    this.setState(
      (s) => {
        const idx = s.collection.findIndex((m) => m.id === id);
        if (idx === -1 && !s.pending.some((m) => m.id === id)) return null;
        return {
          collection: s.collection.filter((m) => m.id !== id),
          pending: s.pending.filter((m) => m.id !== id),
          cursor: idx !== -1 && idx <= s.cursor ? s.cursor - 1 : s.cursor
        };
      },
      () => {
        const s = this.state;
        // Bila kartunya sedang tampil di depan, langsung ganti
        if (s.slots[s.front]?.id === id && (s.phase === 'hold' || s.phase === 'idle')) {
          this.cancelHold();
          this.advance();
        }
      }
    );
  }

  advance() {
    const s = this.state;
    const current = s.slots[s.front];
    const pending = s.pending.slice();
    let cursor = s.cursor;
    // undefined = kartu tidak berganti; null = kembali ke kartu "Selamat Natal"
    let next;
    if (pending.length) {
      next = pending.shift(); // pesan baru dulu, sesuai urutan diterima
    } else if (s.collection.length) {
      // Lanjutkan perulangan koleksi, lewati kartu yang sedang tampil
      const len = s.collection.length;
      let c = (((cursor + 1) % len) + len) % len;
      if (current && s.collection[c].id === current.id) c = (c + 1) % len;
      if (!current || s.collection[c].id !== current.id) {
        cursor = c;
        next = s.collection[c];
      }
    } else if (current) {
      next = null; // kartu terakhir ditarik moderator
    }
    if (next === undefined) {
      this.setState({ phase: 'idle' }); // satu ucapan: kartu tetap tampil
      return;
    }

    const back = 1 - s.front;
    const slots = s.slots.slice();
    slots[back] = next; // kartu berikutnya menunggu di belakang tumpukan
    this.setState({ slots, pending, cursor, phase: 'lift' });
    this.later(this.state.reduced ? T_PUDAR : T_ANGKAT, () => {
      this.setState((st) => ({ phase: 'tuck', turn: st.turn + 1 }));
      this.later(T_SELIP, () => {
        this.setState({ front: back, phase: 'hold' });
        this.scheduleNext(); // 5 detik setelah kartu tiba di depan
      });
    });
  }

  // ---------- Efek "Ramaikan layar" ----------

  triggerEffect(cmd) {
    if (!cmd || !EFEK_LABEL[cmd.type]) return;
    this.fxQueue.push(this.props.arah ? { ...cmd, arah: this.props.arah } : cmd);
    this.pumpFx();
  }

  // Maksimal dua efek bersamaan, satu per sisi
  pumpFx() {
    const free = ['kiri', 'kanan'].filter((side) => !this.busy[side]);
    while (free.length && this.fxQueue.length) {
      const side = free.splice(Math.floor(Math.random() * free.length), 1)[0];
      this.startFx(this.fxQueue.shift(), side);
    }
  }

  startFx(cmd, side) {
    const id = ++this.fxId;
    this.busy[side] = true;
    const setPhase = (phase) =>
      this.setState((s) => ({ effects: s.effects.map((x) => (x.id === id ? { ...x, phase } : x)) }));
    this.setState((s) => ({ effects: s.effects.concat([makeFx(cmd, side, id)]) }));
    this.later(FX_TIMELINE.naik, () => setPhase('naik'));
    this.later(FX_TIMELINE.ledak, () => setPhase('ledak'));
    this.later(FX_TIMELINE.turun, () => setPhase('turun'));
    this.later(FX_TIMELINE.selesai, () => {
      this.setState((s) => ({ effects: s.effects.filter((x) => x.id !== id) }));
      this.busy[side] = false;
      this.pumpFx();
    });
  }

  render() {
    const { slots, front, phase, turn, reduced, effects, pending, collection } = this.state;
    return (
      <>
        <PineCorner width={760} height={560} />
        <PineCorner width={760} height={560} flip />

        <div aria-hidden="true" style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
          {effects.map((e) => (
            <Effect key={e.id} fx={e} reduced={reduced} />
          ))}
        </div>

        <section aria-live="polite" style={{ position: 'absolute', left: 310, top: 140, width: 1300, height: 800 }}>
          <div aria-hidden="true" style={deepStyle(phase, reduced, turn)} />
          {[0, 1].map((i) => (
            <div key={i} aria-hidden={i !== front} style={cardStyle(i === front ? 'front' : 'back', phase, reduced, turn)}>
              <Card msg={slots[i]} />
            </div>
          ))}
        </section>

        {this.props.debug && (
          <div className="wall-debug">
            <span>Fase: {LABEL_FASE[phase]}</span>
            <span>Antrean baru: {pending.length}</span>
            <span>Koleksi: {collection.length}</span>
            <span>Efek: {effects.length + this.fxQueue.length}</span>
          </div>
        )}
      </>
    );
  }
}

function Card({ msg }) {
  const foto = msg?.foto;
  return (
    <div className={`wall-card${foto ? ' wall-card--foto' : ''}`}>
      <div className="wall-card__frame" />
      <svg className="wall-card__seal" width="108" height="108" viewBox="0 0 112 112" aria-hidden="true">
        <circle cx="56" cy="56" r="49" fill="#D6B779" stroke="#D6B779" strokeWidth="10" strokeDasharray="0 10.26" strokeLinecap="round" />
        <circle cx="56" cy="56" r="40" fill="none" stroke="#A88B4F" strokeWidth="1.5" />
        <circle cx="56" cy="56" r="35" fill="none" stroke="#A88B4F" strokeWidth="0.75" opacity="0.7" />
        <g transform="translate(29,29) scale(0.54)">
          <polygon points={STAR_POINTS} fill="#123B32" />
        </g>
      </svg>

      {msg && foto ? (
        <>
          <figure className="wall-polaroid">
            <div className="wall-polaroid__tape" aria-hidden="true" />
            <img src={foto} alt={`Selfie dari ${msg.nama}`} width="300" height="300" decoding="async" />
            <div className="wall-polaroid__star" aria-hidden="true">
              <Star size={28} />
            </div>
          </figure>
          <figure className="wall-card__figure wall-card__figure--foto">
            <blockquote style={{ margin: 0 }}>
              <p className="wall-card__text">{msg.ucapan}</p>
            </blockquote>
            <figcaption className="wall-card__name">— {msg.nama}</figcaption>
          </figure>
        </>
      ) : msg ? (
        <figure className="wall-card__figure">
          <blockquote style={{ margin: 0 }}>
            <p className="wall-card__text">{msg.ucapan}</p>
          </blockquote>
          <figcaption className="wall-card__name">— {msg.nama}</figcaption>
        </figure>
      ) : (
        <div className="wall-empty">
          <h1>Selamat Natal</h1>
          <p>Bagikan ucapan Natalmu untuk jemaat.</p>
        </div>
      )}
    </div>
  );
}

function Effect({ fx, reduced }) {
  const st = fxStyles(fx, reduced);
  return (
    <>
      {/* Bingkai lokal yang diputar sesuai arah muncul: partikel lalu boneka */}
      <div style={st.group}>
        {st.parts.map((p, i) => (
          <div key={i} style={p.style}>
            {p.kind === 'bintang' && (
              <svg width="100%" height="100%" viewBox="0 0 100 100"><polygon points={STAR_POINTS} fill={p.color} /></svg>
            )}
            {p.kind === 'lonceng' && (
              <svg width="100%" height="100%" viewBox="0 0 24 24">
                <path d="M6 16 V11 a6 6 0 0 1 12 0 v5 l1.5 2 h-15 z" fill={p.color} />
                <circle cx="12" cy="20.3" r="2" fill="#A88B4F" />
              </svg>
            )}
          </div>
        ))}

        <div style={st.char}>
          {fx.arah === 'atas' && <Tali />}
          {fx.char === 'bulat' ? <BonekaBulat /> : <BonekaSegitiga />}
          {fx.type === 'lonceng' && <Lonceng swing={!reduced} />}
          {fx.type === 'lilin' && <Lilin flicker={!reduced} />}
        </div>
      </div>

      {/* Label nama selalu tegak, di area sisi layar */}
      <div className="fx-tag" style={st.tag}>
        <span className="fx-tag__name">{fx.name}</span>
        <span className="fx-tag__label">{EFEK_LABEL[fx.type]}</span>
      </div>
    </>
  );
}

/** Tali emas untuk boneka yang turun dari atas (di atas kepala boneka, menjulur ke luar layar). */
function Tali() {
  return (
    <svg style={{ position: 'absolute', left: 58, top: -200, overflow: 'visible' }} width="4" height="206" viewBox="0 0 4 206" aria-hidden="true">
      <path d="M2 0 V206" stroke="#D6B779" strokeWidth="2.5" strokeLinecap="round" opacity="0.9" />
    </svg>
  );
}

function BonekaBulat() {
  return (
    <svg style={{ overflow: 'visible' }} width="120" height="130" viewBox="0 0 120 130">
      <path d="M22 80 L4 54 M98 80 L116 54" stroke="#FFF5E3" strokeWidth="5" strokeLinecap="round" />
      <circle cx="60" cy="10" r="5" fill="none" stroke="#D6B779" strokeWidth="3" />
      <rect x="50" y="14" width="20" height="13" rx="2" fill="#D6B779" />
      <circle cx="60" cy="78" r="50" fill="#842D40" />
      <circle cx="40" cy="50" r="9" fill="#FFFFFF" opacity="0.2" />
      <circle cx="45" cy="66" r="5.5" fill="#FFF5E3" />
      <circle cx="75" cy="66" r="5.5" fill="#FFF5E3" />
      <circle cx="35" cy="84" r="6" fill="#D6B779" opacity="0.55" />
      <circle cx="85" cy="84" r="6" fill="#D6B779" opacity="0.55" />
      <path d="M46 84 Q60 99 74 84" fill="none" stroke="#FFF5E3" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}

function BonekaSegitiga() {
  return (
    <svg style={{ overflow: 'visible' }} width="120" height="130" viewBox="0 0 120 130">
      <path d="M30 90 L8 64 M90 90 L112 64" stroke="#FFF5E3" strokeWidth="5" strokeLinecap="round" />
      <path d="M60 20 L110 124 Q60 114 10 124 Z" fill="#4E9A7C" stroke="#4E9A7C" strokeWidth="8" strokeLinejoin="round" />
      <g transform="translate(46,0) scale(0.28)">
        <polygon points={STAR_POINTS} fill="#D6B779" />
      </g>
      <circle cx="49" cy="78" r="5.5" fill="#FFF5E3" />
      <circle cx="71" cy="78" r="5.5" fill="#FFF5E3" />
      <circle cx="40" cy="94" r="5.5" fill="#D6B779" opacity="0.55" />
      <circle cx="80" cy="94" r="5.5" fill="#D6B779" opacity="0.55" />
      <path d="M49 94 Q60 106 71 94" fill="none" stroke="#FFF5E3" strokeWidth="4" strokeLinecap="round" />
      <circle cx="36" cy="114" r="3.5" fill="#D6B779" />
      <circle cx="60" cy="117" r="3.5" fill="#B5485F" />
      <circle cx="84" cy="114" r="3.5" fill="#D6B779" />
    </svg>
  );
}

function Lonceng({ swing }) {
  return (
    <svg style={{ position: 'absolute', left: 94, top: 8, overflow: 'visible' }} width="44" height="48" viewBox="0 0 44 48">
      <g>
        {swing && (
          <animateTransform attributeName="transform" type="rotate" values="-22 22 4;22 22 4;-22 22 4" dur="0.6s" repeatCount="indefinite" />
        )}
        <circle cx="22" cy="5" r="4" fill="none" stroke="#D6B779" strokeWidth="2.5" />
        <path d="M8 34 V22 a14 14 0 0 1 28 0 v12 l4 5 h-36 z" fill="#D6B779" />
        <circle cx="22" cy="43" r="4.5" fill="#A88B4F" />
      </g>
    </svg>
  );
}

function Lilin({ flicker }) {
  return (
    <svg style={{ position: 'absolute', left: 96, top: -14, overflow: 'visible' }} width="44" height="64" viewBox="0 0 44 64">
      <circle cx="22" cy="16" r="18" fill="#F2DDA8" opacity="0.22">
        {flicker && <animate attributeName="r" values="18;15;19;18" dur="0.9s" repeatCount="indefinite" />}
      </circle>
      <ellipse cx="22" cy="16" rx="6" ry="10" fill="#F2DDA8">
        {flicker && <animate attributeName="ry" values="10;8;11;10" dur="0.9s" repeatCount="indefinite" />}
      </ellipse>
      <ellipse cx="22" cy="19" rx="3" ry="5" fill="#D6B779" />
      <path d="M22 26 V30" stroke="#123B32" strokeWidth="2" />
      <rect x="15" y="30" width="14" height="30" rx="2" fill="#FFF5E3" />
      <path d="M15 35 h14" stroke="#D6B779" strokeWidth="2" />
    </svg>
  );
}
