import { useEffect, useState } from 'react';
import { PineCorner, Star, STAR_POINTS } from '../components/Ornaments.jsx';
import { emitWithAck, getSocket } from '../socket.js';

const MAX_NAMA = 40;
const MAX_UCAPAN = 100;

const EFEK = [
  { id: 'confetti', label: 'Confetti', done: 'Confetti dikirim!' },
  { id: 'bintang', label: 'Hujan bintang', done: 'Hujan bintang dikirim!' },
  { id: 'lonceng', label: 'Lonceng', done: 'Lonceng dibunyikan!' },
  { id: 'kembangapi', label: 'Kembang api', done: 'Kembang api dikirim!' },
  { id: 'lilin', label: 'Lilin', done: 'Lilin dinyalakan!' }
];

export default function Kirim() {
  const [nama, setNama] = useState('');
  const [ucapan, setUcapan] = useState('');
  const [tried, setTried] = useState(false);
  // form | mengirim | terkirim | gagal
  const [status, setStatus] = useState('form');
  const [errorText, setErrorText] = useState('');
  const [token, setToken] = useState(null);
  // Efek terakhir yang terkirim
  const [effect, setEffect] = useState(null);
  // null (siap) | mengirim | jeda (cooldown) | habis (token kedaluwarsa)
  const [effectStatus, setEffectStatus] = useState(null);
  const [effectError, setEffectError] = useState('');
  const [cooldownEnd, setCooldownEnd] = useState(0);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    getSocket();
    document.title = 'Kirim ucapan Natal';
  }, []);

  // Hitung mundur cooldown efek; tombol aktif lagi begitu jeda selesai
  useEffect(() => {
    if (effectStatus !== 'jeda') return undefined;
    const tick = () => {
      const t = Date.now();
      setNow(t);
      if (t >= cooldownEnd) setEffectStatus(null);
    };
    tick();
    const id = setInterval(tick, 200);
    return () => clearInterval(id);
  }, [effectStatus, cooldownEnd]);

  function startCooldown(ms) {
    setCooldownEnd(Date.now() + ms);
    setEffectStatus('jeda');
  }

  const sending = status === 'mengirim';
  const namaMissing = tried && !nama.trim();
  const ucapanMissing = tried && !ucapan.trim();

  async function submit(e) {
    e.preventDefault();
    if (sending) return; // cegah pengiriman ganda
    if (!nama.trim() || !ucapan.trim()) {
      setTried(true);
      return;
    }
    setTried(false);
    setStatus('mengirim');
    const res = await emitWithAck('ucapan:kirim', { nama, ucapan });
    if (res.ok) {
      setToken(res.token);
      setEffect(null);
      setEffectStatus(null);
      setEffectError('');
      setStatus('terkirim');
    } else {
      // Isi formulir tetap dipertahankan
      setErrorText(res.timeout ? 'Ucapan belum terkirim. Periksa koneksi, lalu coba lagi.' : res.error);
      setStatus('gagal');
    }
  }

  async function sendEffect(id) {
    if (effectStatus !== null) return; // sedang mengirim, masih jeda, atau sudah habis
    setEffectStatus('mengirim');
    setEffectError('');
    const res = await emitWithAck('efek:kirim', { token, tipe: id });
    if (res.ok) {
      setEffect(id);
      startCooldown(res.cooldownMs ?? 3000);
    } else if (res.retryInMs) {
      // Server masih menghitung jeda (misalnya setelah memuat ulang halaman)
      startCooldown(res.retryInMs);
    } else if (res.expired) {
      setEffectStatus('habis');
      setEffectError(res.error);
    } else {
      // Koneksi terputus atau galat lain: boleh coba lagi
      setEffectStatus(null);
      setEffectError(res.timeout ? 'Efek belum terkirim. Coba lagi.' : res.error);
    }
  }

  function reset() {
    setNama('');
    setUcapan('');
    setTried(false);
    setStatus('form');
    setToken(null);
    setEffect(null);
    setEffectStatus(null);
    setEffectError('');
    setCooldownEnd(0);
  }

  const effectLocked = effectStatus !== null;
  const sisaDetik = Math.max(1, Math.ceil((cooldownEnd - now) / 1000));
  const doneText = EFEK.find((f) => f.id === effect)?.done;
  let effectHint = 'Pilih efek. Efek muncul di layar bersama namamu.';
  if (effectStatus === 'mengirim') effectHint = 'Mengirim efek…';
  else if (effectStatus === 'jeda') effectHint = `${doneText ? `${doneText} ` : ''}Efek berikutnya bisa dikirim dalam ${sisaDetik} detik.`;
  else if (effectError) effectHint = effectError;
  else if (effect) effectHint = `${doneText} Mau kirim efek lagi?`;

  return (
    <div className="kirim">
      <PineCorner width={260} height={210} scale={0.42} />
      <PineCorner width={260} height={210} scale={0.42} flip berries={false} />

      <div className="kirim__inner">
        <div className="brand">
          <Star size={14} />
          <span>Salam Natal</span>
        </div>

        <main className="paper">
          <Stamp />

          {status !== 'terkirim' ? (
            <form className="form" onSubmit={submit} noValidate>
              <header className="form__header">
                <h1 className="title">Kirim ucapan Natal</h1>
                <p className="muted">Ucapanmu akan tampil di layar gereja.</p>
              </header>

              <div className="field">
                <label htmlFor="nama" className="label">Nama</label>
                <input
                  id="nama"
                  className="input"
                  type="text"
                  maxLength={MAX_NAMA}
                  autoComplete="name"
                  placeholder="Keluarga Daniel"
                  value={nama}
                  readOnly={sending}
                  aria-invalid={namaMissing}
                  aria-describedby={namaMissing ? 'nama-error' : undefined}
                  onChange={(e) => setNama(e.target.value.slice(0, MAX_NAMA))}
                />
                {namaMissing && <span id="nama-error" className="field-error">Isi nama terlebih dahulu.</span>}
              </div>

              <div className="field">
                <label htmlFor="ucapan" className="label">Ucapan Natal</label>
                <textarea
                  id="ucapan"
                  className="input input--area"
                  maxLength={MAX_UCAPAN}
                  rows={4}
                  placeholder="Apa harapan Natalmu untuk jemaat?"
                  value={ucapan}
                  readOnly={sending}
                  aria-invalid={ucapanMissing}
                  aria-describedby="ucapan-hitung"
                  onChange={(e) => setUcapan(e.target.value.slice(0, MAX_UCAPAN))}
                />
                <div className="field__meta">
                  <span className="field-error">{ucapanMissing ? 'Tulis ucapanmu terlebih dahulu.' : ''}</span>
                  <span id="ucapan-hitung" className={`counter${ucapan.length >= 90 ? ' counter--near' : ''}`} aria-live="polite">
                    {ucapan.length}/{MAX_UCAPAN}
                  </span>
                </div>
              </div>

              {status === 'gagal' && (
                <div className="alert" role="alert">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#842D40" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <circle cx="12" cy="12" r="9.5" />
                    <path d="M12 7.5v5.5" />
                    <path d="M12 16.5h.01" />
                  </svg>
                  <span>{errorText} Isi formulirmu tetap tersimpan.</span>
                </div>
              )}

              {sending ? (
                <button type="button" className="btn btn--primary btn--busy" disabled aria-busy="true">
                  <Star size={18} color="#FFF5E3" />
                  <span>Mengirim…</span>
                </button>
              ) : (
                <button type="submit" className="btn btn--primary">
                  {status === 'gagal' ? 'Coba lagi' : 'Kirim ucapan'}
                </button>
              )}
            </form>
          ) : (
            <div className="done" role="status">
              <Envelope />
              <div className="done__text">
                <h1 className="title title--done">Ucapanmu sudah masuk antrean. Selamat Natal!</h1>
                <p className="muted">Nantikan namamu tampil di layar gereja.</p>
              </div>

              <section className="effects" aria-labelledby="ramai-judul">
                <div className="effects__head">
                  <h2 id="ramai-judul" className="effects__title">Ramaikan layar gereja</h2>
                  <p className="muted muted--sm" aria-live="polite">{effectHint}</p>
                </div>
                <div className="effects__grid">
                  {EFEK.map((f) => {
                    // Efek yang baru terkirim tetap disorot selama jeda
                    const chosen = effectStatus === 'jeda' && effect === f.id;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        className={`effect${chosen ? ' effect--chosen' : ''}`}
                        disabled={effectLocked}
                        aria-pressed={chosen}
                        onClick={() => sendEffect(f.id)}
                      >
                        <EffectIcon id={f.id} />
                        <span>{f.label}</span>
                      </button>
                    );
                  })}
                </div>
              </section>

              <button type="button" className="btn btn--outline" onClick={reset}>Tulis ucapan lain</button>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

function Stamp() {
  return (
    <svg className="stamp" width="60" height="68" viewBox="0 0 60 68" aria-hidden="true">
      <rect x="2" y="2" width="56" height="64" fill="#842D40" />
      <rect x="2" y="2" width="56" height="64" fill="none" stroke="#FFF5E3" strokeWidth="5" strokeDasharray="0 8" strokeLinecap="round" />
      <rect x="8" y="8" width="44" height="52" fill="none" stroke="#D6B779" strokeWidth="1" />
      <g transform="translate(14,11) scale(0.32)">
        <polygon points={STAR_POINTS} fill="#D6B779" />
      </g>
      <text x="30" y="54" textAnchor="middle" fontFamily="DM Sans, sans-serif" fontSize="7" fontWeight="700" letterSpacing="1.2" fill="#D6B779">NATAL</text>
    </svg>
  );
}

function Envelope() {
  return (
    <svg width="160" height="118" viewBox="0 0 200 148" aria-hidden="true">
      <rect x="10" y="26" width="180" height="112" rx="4" fill="#F1DFBC" stroke="#C3A46A" strokeWidth="2" />
      <path d="M12 136 L84 80 M188 136 L116 80" fill="none" stroke="#C3A46A" strokeWidth="2" />
      <path d="M12 28 L100 90 L188 28 Z" fill="#E8D0A0" stroke="#C3A46A" strokeWidth="2" strokeLinejoin="round" />
      <circle cx="100" cy="90" r="21" fill="#842D40" stroke="#842D40" strokeWidth="6" strokeDasharray="0 6.6" strokeLinecap="round" />
      <circle cx="100" cy="90" r="15.5" fill="none" stroke="#D6B779" strokeWidth="1" />
      <g transform="translate(86,76) scale(0.28)">
        <polygon points={STAR_POINTS} fill="#D6B779" />
      </g>
    </svg>
  );
}

function EffectIcon({ id }) {
  const common = {
    width: 26, height: 26, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
    strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true
  };
  switch (id) {
    case 'confetti':
      return <svg {...common}><path d="M4 20 L9 8 L16 15 Z" /><path d="M14 3.5 v2.5 M19.5 4.5 l-1.8 1.8 M20.5 10 h-2.5 M12.5 9 l2.5 -2.5" /></svg>;
    case 'bintang':
      return <svg {...common}><path d="M12 3 l2.6 5.6 6 .7 -4.5 4.1 1.2 6 -5.3 -3 -5.3 3 1.2 -6 -4.5 -4.1 6 -.7 z" /></svg>;
    case 'lonceng':
      return <svg {...common}><path d="M6 16 V11 a6 6 0 0 1 12 0 v5 l1.5 2 h-15 z" /><path d="M10 20.5 a2 2 0 0 0 4 0" /><path d="M12 3 v2" /></svg>;
    case 'kembangapi':
      return <svg {...common}><path d="M12 3v3.5 M12 17.5V21 M3 12h3.5 M17.5 12H21 M5.6 5.6l2.5 2.5 M15.9 15.9l2.5 2.5 M5.6 18.4l2.5-2.5 M15.9 8.1l2.5-2.5" /><circle cx="12" cy="12" r="1.5" /></svg>;
    default:
      return <svg {...common}><path d="M9 11 h6 v10 h-6 z" /><path d="M12 3 c2 2.5 2 4.5 0 5.5 c-2 -1 -2 -3 0 -5.5 z" /></svg>;
  }
}
