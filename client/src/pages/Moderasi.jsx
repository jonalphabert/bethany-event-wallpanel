import { useEffect, useRef, useState } from 'react';
import { Star } from '../components/Ornaments.jsx';
import { emitWithAck, getSocket } from '../socket.js';

// PIN disimpan per tab (sessionStorage) supaya koneksi yang putus bisa masuk lagi otomatis
const PIN_KEY = 'salam-natal:pin-moderasi';

const HASIL = {
  tampil: 'Tampil dengan foto',
  tampilTeks: 'Tampil',
  teks: 'Tampil tanpa foto',
  sembunyi: 'Disembunyikan',
  otomatis: 'Diturunkan otomatis'
};

const KOLOM = { nama: 'nama', ucapan: 'ucapan' };

function CatatanNama({ info }) {
  return (
    <p className="mod-kasar">
      Nama asli diganti: <b>{info.asli}</b> (kata: {info.kata})
    </p>
  );
}

function CatatanKataKasar({ info }) {
  return (
    <p className="mod-kasar">
      Kata kasar terdeteksi di {KOLOM[info.kolom] || 'ucapan'}: <b>{info.kata}</b>
    </p>
  );
}

function waktuLalu(iso, now) {
  const menit = Math.floor(Math.max(0, now - Date.parse(iso)) / 60000);
  if (menit < 1) return 'baru saja';
  if (menit < 60) return `${menit} menit lalu`;
  return `${Math.floor(menit / 60)} jam lalu`;
}

function bacaPin() {
  try {
    return sessionStorage.getItem(PIN_KEY);
  } catch {
    return null;
  }
}

function simpanPin(pin) {
  try {
    if (pin) sessionStorage.setItem(PIN_KEY, pin);
    else sessionStorage.removeItem(PIN_KEY);
  } catch {
    // Mode privat: PIN cukup diingat selama halaman terbuka
  }
}

export default function Moderasi() {
  const [pin, setPin] = useState('');
  // keluar | memeriksa | masuk
  const [auth, setAuth] = useState('keluar');
  const [error, setError] = useState('');
  const [data, setData] = useState(null);
  const [online, setOnline] = useState(true);
  const [busy, setBusy] = useState({});
  const [aksiError, setAksiError] = useState('');
  const [now, setNow] = useState(() => Date.now());
  const [silentBusy, setSilentBusy] = useState(false);
  const [selfieBusy, setSelfieBusy] = useState(false);
  // Daftar lengkap ucapan yang sudah ditampilkan, dimuat saat "Lihat semua" dibuka
  const [lihatSemua, setLihatSemua] = useState(false);
  const [semuaRiwayat, setSemuaRiwayat] = useState(null);
  const pinRef = useRef(null);

  async function gabung(p, otomatis = false) {
    setAuth('memeriksa');
    setError('');
    const res = await emitWithAck('moderasi:gabung', { pin: p });
    if (res.ok) {
      pinRef.current = p;
      simpanPin(p);
      setData({
        silent: res.silent,
        selfie: res.selfie,
        menunggu: res.menunggu,
        riwayat: res.riwayat,
        jumlahRiwayat: res.jumlahRiwayat,
        disembunyikan: res.disembunyikan,
        jumlah: res.jumlah
      });
      setAuth('masuk');
      setPin('');
      return;
    }
    if (res.timeout && otomatis && pinRef.current) {
      // Server belum terjangkau: tetap di dasbor, coba lagi saat tersambung
      setAuth(data ? 'masuk' : 'keluar');
      return;
    }
    pinRef.current = null;
    simpanPin(null);
    setAuth('keluar');
    setData(null);
    if (res.timeout) setError('Tidak bisa terhubung ke server. Periksa koneksi, lalu coba lagi.');
    else setError(otomatis ? 'PIN tersimpan sudah tidak berlaku. Masukkan PIN lagi.' : res.error);
  }

  useEffect(() => {
    document.title = 'Moderasi Salam Natal';
    const socket = getSocket();
    const onStatus = (snap) => setData(snap);
    const onConnect = () => {
      setOnline(true);
      if (pinRef.current) gabung(pinRef.current, true);
    };
    const onDisconnect = () => setOnline(false);
    socket.on('moderasi:status', onStatus);
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);

    const saved = bacaPin();
    if (saved) {
      pinRef.current = saved;
      if (socket.connected) gabung(saved, true);
      else setAuth('memeriksa');
    }
    const tick = setInterval(() => setNow(Date.now()), 30000);
    return () => {
      socket.off('moderasi:status', onStatus);
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      clearInterval(tick);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Muat ulang daftar lengkap setiap ada perubahan selama "Lihat semua" terbuka
  useEffect(() => {
    if (!lihatSemua || auth !== 'masuk') {
      setSemuaRiwayat(null);
      return undefined;
    }
    let aktif = true;
    emitWithAck('moderasi:riwayat').then((res) => {
      if (aktif && res.ok) setSemuaRiwayat(res.riwayat);
    });
    return () => {
      aktif = false;
    };
  }, [lihatSemua, auth, data]);

  function masuk(e) {
    e.preventDefault();
    if (!pin.trim() || auth === 'memeriksa') return;
    gabung(pin.trim());
  }

  function keluar() {
    pinRef.current = null;
    simpanPin(null);
    emitWithAck('moderasi:keluar');
    setAuth('keluar');
    setData(null);
  }

  async function aksi(event, id, payload) {
    setBusy((b) => ({ ...b, [id]: true }));
    setAksiError('');
    const res = await emitWithAck(event, { id, ...payload });
    setBusy((b) => {
      const next = { ...b };
      delete next[id];
      return next;
    });
    if (!res.ok) setAksiError(res.timeout ? 'Koneksi terputus. Coba lagi.' : res.error);
  }

  async function ubahSilent(aktif) {
    setSilentBusy(true);
    setAksiError('');
    const res = await emitWithAck('moderasi:silent', { aktif });
    setSilentBusy(false);
    if (res.ok) setData((d) => (d ? { ...d, silent: res.silent } : d));
    else setAksiError(res.timeout ? 'Koneksi terputus. Coba lagi.' : res.error);
  }

  async function ubahSelfie(izinkan) {
    setSelfieBusy(true);
    setAksiError('');
    const res = await emitWithAck('moderasi:selfie', { izinkan });
    setSelfieBusy(false);
    if (res.ok) setData((d) => (d ? { ...d, selfie: res.selfie } : d));
    else setAksiError(res.timeout ? 'Koneksi terputus. Coba lagi.' : res.error);
  }

  if (auth !== 'masuk') {
    return (
      <div className="mod mod--login">
        <main className="mod-login">
          <div className="mod-brand mod-brand--dark">
            <Star size={18} />
            <span className="mod-brand__name">Salam Natal</span>
            <span>· Moderasi</span>
          </div>
          <h1 className="mod-title">Masuk tim multimedia</h1>
          <p className="mod-muted">Masukkan PIN untuk memeriksa ucapan sebelum tampil di layar gereja.</p>
          <form className="mod-login__form" onSubmit={masuk}>
            <label htmlFor="pin" className="label">PIN moderasi</label>
            <input
              id="pin"
              className="input"
              type="password"
              inputMode="numeric"
              autoComplete="off"
              value={pin}
              aria-invalid={!!error}
              aria-describedby={error ? 'pin-error' : undefined}
              onChange={(e) => setPin(e.target.value)}
            />
            {error && (
              <div id="pin-error" className="alert" role="alert">
                <span>{error}</span>
              </div>
            )}
            <button type="submit" className="btn btn--primary" disabled={auth === 'memeriksa'} aria-busy={auth === 'memeriksa'}>
              {auth === 'memeriksa' ? 'Memeriksa…' : 'Masuk'}
            </button>
          </form>
        </main>
      </div>
    );
  }

  const { silent = false, selfie = true, menunggu = [], riwayat = [], jumlahRiwayat = 0, disembunyikan = [], jumlah = {} } = data || {};
  const daftarRiwayat = lihatSemua && semuaRiwayat ? semuaRiwayat : riwayat;

  return (
    <div className="mod">
      <header className="mod-header">
        <div className="mod-header__inner">
          <div className="mod-brand">
            <Star size={20} />
            <span className="mod-brand__name">Salam Natal</span>
            <span>· Moderasi</span>
          </div>
          <div className="mod-counts">
            <span><b>{jumlah.menunggu ?? menunggu.length}</b> menunggu</span>
            <span><b>{jumlah.tampil ?? 0}</b> tampil di layar</span>
            <span><b>{jumlah.disembunyikan ?? 0}</b> disembunyikan</span>
            <button type="button" className="mod-logout" onClick={keluar}>Keluar</button>
          </div>
        </div>
      </header>

      {!online && (
        <div className="mod-offline" role="status">Koneksi terputus. Menyambung ulang…</div>
      )}

      <main className="mod-main">
        <div className="mod-intro">
          <h1 className="mod-title">Menunggu persetujuan</h1>
          <p className="mod-muted">
            {silent
              ? 'Mode senyap aktif: semua ucapan, dengan atau tanpa foto, ditahan di sini sampai disetujui.'
              : selfie
                ? 'Ucapan dengan selfie tampil di layar setelah disetujui. Ucapan tanpa foto langsung tampil dan tidak masuk daftar ini.'
                : 'Selfie sedang dinonaktifkan, jadi ucapan baru langsung tampil di layar. Ucapan berfoto yang sudah masuk tetap menunggu keputusanmu di sini.'}
          </p>
        </div>

        <section className={`mod-silent${silent ? ' mod-silent--aktif' : ''}`} aria-labelledby="silent-judul">
          <div className="mod-silent__text">
            <h2 id="silent-judul" className="mod-silent__title">
              Mode senyap <span className="mod-silent__state">{silent ? 'Aktif' : 'Nonaktif'}</span>
            </h2>
            <p className="mod-silent__desc">
              {silent
                ? 'Ucapan baru tidak langsung tampil di layar. Ucapan yang sudah ditahan tetap menunggu keputusanmu meski mode senyap dimatikan.'
                : 'Nyalakan untuk menahan semua ucapan baru, termasuk yang tanpa foto, sebelum tampil di layar.'}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={silent}
            aria-labelledby="silent-judul"
            className="mod-switch"
            disabled={silentBusy}
            aria-busy={silentBusy}
            onClick={() => ubahSilent(!silent)}
          >
            <span className="mod-switch__knob" aria-hidden="true" />
          </button>
        </section>

        <section className={`mod-silent${selfie ? '' : ' mod-silent--aktif'}`} aria-labelledby="selfie-judul">
          <div className="mod-silent__text">
            <h2 id="selfie-judul" className="mod-silent__title">
              Selfie jemaat <span className="mod-silent__state">{selfie ? 'Diizinkan' : 'Dinonaktifkan'}</span>
            </h2>
            <p className="mod-silent__desc">
              {selfie
                ? 'Jemaat bisa menambahkan selfie di ucapannya. Matikan bila tidak ingin menerima foto, misalnya saat antrean terlalu ramai.'
                : 'Pilihan selfie disembunyikan di ponsel jemaat dan unggahan foto ditolak. Ucapan berfoto yang sudah masuk tetap menunggu keputusanmu.'}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={selfie}
            aria-labelledby="selfie-judul"
            className="mod-switch mod-switch--izin"
            disabled={selfieBusy}
            aria-busy={selfieBusy}
            onClick={() => ubahSelfie(!selfie)}
          >
            <span className="mod-switch__knob" aria-hidden="true" />
          </button>
        </section>

        {aksiError && (
          <div className="alert" role="alert">
            <span>{aksiError}</span>
          </div>
        )}

        {menunggu.length ? (
          <div className="mod-grid">
            {menunggu.map((m) => (
              <article key={m.id} className="mod-card" aria-busy={!!busy[m.id]}>
                {m.foto && (
                  <div className="mod-card__foto">
                    <img src={m.foto} alt={`Selfie dari ${m.nama}`} loading="lazy" />
                  </div>
                )}
                <div className="mod-card__body">
                  <div className="mod-card__meta">
                    <h2 className="mod-card__name">{m.nama}</h2>
                    <span className="mod-card__time">{waktuLalu(m.createdAt, now)}</span>
                  </div>
                  <p className="mod-card__text">{m.ucapan}</p>
                  {m.namaDisamarkan && <CatatanNama info={m.namaDisamarkan} />}
                  {m.kataKasar && <CatatanKataKasar info={m.kataKasar} />}
                  {m.foto ? (
                  <div className="mod-actions">
                    <button
                      type="button"
                      className="btn btn--primary btn--sm mod-actions__wide"
                      disabled={!!busy[m.id]}
                      aria-label={`Tampilkan ucapan ${m.nama} dengan foto`}
                      onClick={() => aksi('moderasi:putuskan', m.id, { keputusan: 'tampil' })}
                    >
                      Tampilkan dengan foto
                    </button>
                    <button
                      type="button"
                      className="btn btn--outline btn--sm"
                      disabled={!!busy[m.id]}
                      aria-label={`Tampilkan ucapan ${m.nama} tanpa foto`}
                      onClick={() => aksi('moderasi:putuskan', m.id, { keputusan: 'teks' })}
                    >
                      Tanpa foto
                    </button>
                    <button
                      type="button"
                      className="btn btn--muted btn--sm"
                      disabled={!!busy[m.id]}
                      aria-label={`Sembunyikan ucapan ${m.nama}`}
                      onClick={() => aksi('moderasi:putuskan', m.id, { keputusan: 'sembunyi' })}
                    >
                      Sembunyikan
                    </button>
                  </div>
                  ) : (
                  <div className="mod-actions">
                    <button
                      type="button"
                      className="btn btn--primary btn--sm"
                      disabled={!!busy[m.id]}
                      aria-label={`Tampilkan ucapan ${m.nama}`}
                      onClick={() => aksi('moderasi:putuskan', m.id, { keputusan: 'tampil' })}
                    >
                      Tampilkan
                    </button>
                    <button
                      type="button"
                      className="btn btn--muted btn--sm"
                      disabled={!!busy[m.id]}
                      aria-label={`Sembunyikan ucapan ${m.nama}`}
                      onClick={() => aksi('moderasi:putuskan', m.id, { keputusan: 'sembunyi' })}
                    >
                      Sembunyikan
                    </button>
                  </div>
                  )}
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="mod-empty">
            <Star size={40} />
            <h2>Semua sudah diperiksa</h2>
            <p className="mod-muted">
              {silent ? 'Ucapan baru akan muncul di sini secara otomatis.' : 'Selfie baru akan muncul di sini secara otomatis.'}
            </p>
          </div>
        )}

        {disembunyikan.length > 0 && (
          <section className="mod-history" aria-labelledby="disembunyikan">
            <h2 id="disembunyikan" className="mod-history__title">Disembunyikan ({disembunyikan.length})</h2>
            <p className="mod-muted mod-history__desc">
              Semua ucapan yang disembunyikan, termasuk yang diturunkan otomatis karena kata kasar. Bila ternyata pantas, tampilkan langsung dari sini.
            </p>
            <ul>
              {disembunyikan.map((r) => (
                <li key={r.id}>
                  <b>{r.nama}</b>
                  <span className={`mod-badge mod-badge--${r.otomatis ? 'otomatis' : 'sembunyi'}`}>
                    {r.otomatis ? HASIL.otomatis : HASIL.sembunyi}
                  </span>
                  <span className="mod-card__time">{waktuLalu(r.diputuskanPada || r.createdAt, now)}</span>
                  <span className="mod-history__aksi">
                    {r.foto ? (
                      <>
                        <button
                          type="button"
                          className="text-btn"
                          disabled={!!busy[r.id]}
                          aria-label={`Tampilkan ucapan ${r.nama} dengan foto`}
                          onClick={() => aksi('moderasi:pulihkan', r.id, { keputusan: 'tampil' })}
                        >
                          Tampilkan dengan foto
                        </button>
                        <button
                          type="button"
                          className="text-btn"
                          disabled={!!busy[r.id]}
                          aria-label={`Tampilkan ucapan ${r.nama} tanpa foto`}
                          onClick={() => aksi('moderasi:pulihkan', r.id, { keputusan: 'teks' })}
                        >
                          Tanpa foto
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        className="text-btn"
                        disabled={!!busy[r.id]}
                        aria-label={`Tampilkan ucapan ${r.nama}`}
                        onClick={() => aksi('moderasi:pulihkan', r.id, { keputusan: 'tampil' })}
                      >
                        Tampilkan
                      </button>
                    )}
                  </span>
                  <div className="mod-history__detail">
                    {r.foto && <img className="mod-history__foto" src={r.foto} alt={`Selfie dari ${r.nama}`} loading="lazy" />}
                    <span className="mod-history__ucapan">“{r.ucapan}”</span>
                    {r.namaDisamarkan && <CatatanNama info={r.namaDisamarkan} />}
                    {r.kataKasar && <CatatanKataKasar info={r.kataKasar} />}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        {riwayat.length > 0 && (
          <section className="mod-history" aria-labelledby="riwayat">
            <h2 id="riwayat" className="mod-history__title">Sudah ditampilkan</h2>
            <ul>
              {daftarRiwayat.map((r) => (
                <li key={r.id}>
                  <b>{r.nama}</b>
                  <span className={`mod-badge mod-badge--${r.keputusan}`}>
                    {r.keputusan === 'tampil' && !r.foto ? HASIL.tampilTeks : HASIL[r.keputusan]}
                  </span>
                  <span className="mod-card__time">{waktuLalu(r.diputuskanPada, now)}</span>
                  <button
                    type="button"
                    className="text-btn mod-history__undo"
                    disabled={!!busy[r.id]}
                    aria-label={`Batalkan keputusan untuk ${r.nama}`}
                    onClick={() => aksi('moderasi:batalkan', r.id)}
                  >
                    Batalkan
                  </button>
                  {r.namaDisamarkan && (
                    <div className="mod-history__detail">
                      <CatatanNama info={r.namaDisamarkan} />
                    </div>
                  )}
                </li>
              ))}
            </ul>
            {jumlahRiwayat > riwayat.length && (
              <button type="button" className="text-btn mod-history__more" onClick={() => setLihatSemua((v) => !v)}>
                {lihatSemua ? 'Tampilkan yang terbaru saja' : `Lihat semua (${jumlahRiwayat})`}
              </button>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
