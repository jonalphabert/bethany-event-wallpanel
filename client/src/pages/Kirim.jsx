import { useEffect, useRef, useState } from 'react';
import { PineCorner, Star, STAR_POINTS } from '../components/Ornaments.jsx';
import { kompresFoto, unggahFoto } from '../selfie.js';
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

// status foto: kosong | mengunggah | siap | gagal
const FOTO_KOSONG = { status: 'kosong', preview: null, fotoId: null, progress: 0, error: '' };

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

  // Selfie (opsional)
  const [foto, setFoto] = useState(FOTO_KOSONG);
  const [menungguFoto, setMenungguFoto] = useState(false);
  const inputRef = useRef(null);
  const blobRef = useRef(null);
  const uploadRef = useRef(null);
  const previewRef = useRef(null);
  const fotoSeq = useRef(0);
  // Izin selfie dari tim multimedia; bila dimatikan, pilihan selfie disembunyikan
  const [selfieAktif, setSelfieAktif] = useState(true);
  // Pemberitahuan bila foto yang sudah dipilih dilepas karena selfie dinonaktifkan
  const [selfieInfo, setSelfieInfo] = useState('');

  // Setelah terkirim: id ucapan dan kabar moderasi (null bila tanpa foto)
  const [itemId, setItemId] = useState(null);
  // Rahasia pengirim untuk memantau kabar moderasi ucapan ini
  const kunciRef = useRef(null);
  // menunggu | tampil | teks | sembunyi
  const [moderasi, setModerasi] = useState(null);
  // Apakah ucapan terakhir dikirim bersama foto
  const [berfoto, setBerfoto] = useState(false);
  // Nama pengganti bila nama asli mengandung kata kasar
  const [namaPengganti, setNamaPengganti] = useState(null);
  // Ucapan yang diturunkan otomatis saat mode senyap: efek ikut ditahan
  const [efekDitahan, setEfekDitahan] = useState(false);

  useEffect(() => {
    getSocket();
    document.title = 'Kirim ucapan Natal';
    return () => {
      uploadRef.current?.abort();
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    };
  }, []);

  // Pengaturan dari server: apakah selfie sedang diizinkan
  useEffect(() => {
    const socket = getSocket();
    const terapkan = (d) => {
      if (typeof d?.selfie === 'boolean') setSelfieAktif(d.selfie);
    };
    const ambil = async () => {
      const res = await emitWithAck('pengaturan:ambil');
      if (res.ok) terapkan(res);
    };
    ambil();
    socket.on('pengaturan', terapkan);
    socket.io.on('reconnect', ambil);
    return () => {
      socket.off('pengaturan', terapkan);
      socket.io.off('reconnect', ambil);
    };
  }, []);

  // Selfie dinonaktifkan saat foto sudah dipilih: foto dilepas, ucapan tetap bisa dikirim
  useEffect(() => {
    if (selfieAktif) {
      setSelfieInfo('');
      return;
    }
    if (foto.status === 'kosong') return;
    hapusFoto();
    setSelfieInfo('Selfie sedang tidak diterima, jadi fotomu dilepas. Ucapanmu tetap bisa dikirim tanpa foto.');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selfieAktif, foto.status]);

  // Kabar keputusan tim multimedia untuk ucapan berfoto
  useEffect(() => {
    if (!itemId) return undefined;
    const socket = getSocket();
    const onStatus = (d) => {
      if (d?.id !== itemId) return;
      setModerasi(d.status);
      // Ucapan akhirnya disetujui: token efek baru menggantikan yang sudah dicabut atau habis
      if (d.token) {
        setToken(d.token);
        setEffectStatus(null);
        setEffectError('');
        setCooldownEnd(0);
        setEfekDitahan(false);
      }
    };
    // Setelah tersambung ulang, minta kabar terbaru
    const onConnect = async () => {
      const res = await emitWithAck('ucapan:pantau', { id: itemId, kunci: kunciRef.current });
      if (res.ok) setModerasi(res.status);
    };
    socket.on('ucapan:status', onStatus);
    socket.io.on('reconnect', onConnect);
    return () => {
      socket.off('ucapan:status', onStatus);
      socket.io.off('reconnect', onConnect);
    };
  }, [itemId]);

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

  // Kirim yang ditekan saat foto masih diunggah: lanjut begitu unggahan selesai
  useEffect(() => {
    if (!menungguFoto || foto.status === 'mengunggah') return;
    setMenungguFoto(false);
    if (foto.status === 'gagal') {
      // Biarkan jemaat memilih: coba unggah lagi atau kirim tanpa foto
      setStatus('form');
      return;
    }
    kirim(foto.status === 'siap' ? foto.fotoId : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [menungguFoto, foto.status]);

  function startCooldown(ms) {
    setCooldownEnd(Date.now() + ms);
    setEffectStatus('jeda');
  }

  // ---------- Selfie ----------

  function gantiPreview(url) {
    if (previewRef.current && previewRef.current !== url) URL.revokeObjectURL(previewRef.current);
    previewRef.current = url;
  }

  async function mulaiUnggah(blob, preview) {
    const seq = ++fotoSeq.current;
    setFoto({ status: 'mengunggah', preview, fotoId: null, progress: 0.08, error: '' });
    const up = unggahFoto(blob, (p) => {
      if (fotoSeq.current === seq) setFoto((f) => ({ ...f, progress: 0.08 + p * 0.92 }));
    });
    uploadRef.current = up;
    const res = await up.promise;
    if (fotoSeq.current !== seq || res.aborted) return;
    uploadRef.current = null;
    if (res.ok) setFoto({ status: 'siap', preview, fotoId: res.fotoId, progress: 1, error: '' });
    else if (res.selfieNonaktif) setSelfieAktif(false);
    else setFoto({ status: 'gagal', preview, fotoId: null, progress: 0, error: res.error });
  }

  async function pilihFoto(e) {
    const file = e.target.files?.[0];
    e.target.value = ''; // supaya foto yang sama bisa dipilih lagi
    if (!file) return;
    uploadRef.current?.abort();
    uploadRef.current = null;
    gantiPreview(null);
    blobRef.current = null;
    const seq = ++fotoSeq.current;
    if (!file.type.startsWith('image/')) {
      setFoto({ ...FOTO_KOSONG, status: 'gagal', error: 'File ini bukan foto.' });
      return;
    }
    setFoto({ ...FOTO_KOSONG, status: 'mengunggah', progress: 0.02 });
    let blob;
    try {
      blob = await kompresFoto(file);
    } catch {
      // Misalnya foto HEIC di Android, yang belum bisa dibaca browser
      if (fotoSeq.current === seq) setFoto({ ...FOTO_KOSONG, status: 'gagal', error: 'Format foto ini belum bisa dibaca. Coba foto lain.' });
      return;
    }
    if (fotoSeq.current !== seq) return;
    blobRef.current = blob;
    const preview = URL.createObjectURL(blob);
    gantiPreview(preview);
    mulaiUnggah(blob, preview);
  }

  function hapusFoto() {
    fotoSeq.current++;
    uploadRef.current?.abort();
    uploadRef.current = null;
    gantiPreview(null);
    blobRef.current = null;
    setFoto(FOTO_KOSONG);
  }

  function cobaLagiFoto() {
    if (blobRef.current) mulaiUnggah(blobRef.current, foto.preview);
    else inputRef.current?.click();
  }

  // ---------- Kirim ucapan ----------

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
    if (foto.status === 'mengunggah') {
      setMenungguFoto(true);
      return;
    }
    kirim(foto.status === 'siap' ? foto.fotoId : null);
  }

  async function kirim(fotoId) {
    const res = await emitWithAck('ucapan:kirim', { nama, ucapan, fotoId });
    if (res.ok) {
      setToken(res.token);
      setEffect(null);
      setEffectStatus(null);
      setEffectError('');
      kunciRef.current = res.kunci || null;
      setItemId(res.id);
      setModerasi(res.otomatis ? 'otomatis' : res.menunggu ? 'menunggu' : null);
      setNamaPengganti(res.namaDisamarkan ? res.nama : null);
      setEfekDitahan(!!res.efekDitahan);
      setBerfoto(!!fotoId);
      setStatus('terkirim');
    } else if (res.selfieNonaktif) {
      // Selfie baru saja dinonaktifkan: foto dilepas, jemaat tinggal menekan Kirim lagi
      setSelfieAktif(false);
      setStatus('form');
    } else if (res.fotoGagal) {
      setFoto((f) => ({ ...f, status: 'gagal', fotoId: null, error: res.error }));
      setStatus('form');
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
    } else if (res.ditahan) {
      // Ucapan masih ditahan mode senyap: efek bisa dicoba lagi setelah disetujui
      setEffectStatus(null);
      setEffectError(res.error);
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
    setItemId(null);
    kunciRef.current = null;
    setModerasi(null);
    setBerfoto(false);
    setNamaPengganti(null);
    setEfekDitahan(false);
    setSelfieInfo('');
    hapusFoto();
  }

  const disembunyikan = moderasi === 'sembunyi';
  // Ucapan tanpa foto yang ditahan mode senyap belum boleh mengirim efek
  const ditahan = (moderasi === 'menunggu' && !berfoto) || (moderasi === 'otomatis' && efekDitahan);
  const effectLocked = effectStatus !== null || disembunyikan || ditahan;
  const sisaDetik = Math.max(1, Math.ceil((cooldownEnd - now) / 1000));
  const doneText = EFEK.find((f) => f.id === effect)?.done;
  let effectHint = moderasi === 'otomatis'
    ? 'Ucapanmu tidak tampil, tetapi kamu tetap bisa meramaikan layar dengan efek.'
    : 'Pilih efek. Efek muncul di layar bersama namamu.';
  if (disembunyikan) effectHint = 'Efek tidak tersedia untuk ucapan ini.';
  else if (ditahan) effectHint = 'Efek bisa dikirim setelah ucapanmu disetujui.';
  else if (effectStatus === 'mengirim') effectHint = 'Mengirim efek…';
  else if (effectStatus === 'jeda') effectHint = `${doneText ? `${doneText} ` : ''}Efek berikutnya bisa dikirim dalam ${sisaDetik} detik.`;
  else if (effectError) effectHint = effectError;
  else if (effect) effectHint = `${doneText} Mau kirim efek lagi?`;

  const persen = Math.round(foto.progress * 100);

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

              {selfieAktif ? (
                <section className="field" aria-labelledby="selfie-judul">
                  <h2 id="selfie-judul" className="label label--heading">
                    Selfie <span className="label__opt">(opsional)</span>
                  </h2>
                  <input
                    ref={inputRef}
                    className="visually-hidden"
                    type="file"
                    accept="image/*"
                    tabIndex={-1}
                    aria-hidden="true"
                    onChange={pilihFoto}
                  />

                  {foto.status === 'kosong' ? (
                    <button type="button" className="selfie-add" disabled={sending} onClick={() => inputRef.current?.click()}>
                      <span className="selfie-add__icon"><CameraIcon /></span>
                      <span className="selfie-add__text">
                        <span className="selfie-add__title">Tambah selfie</span>
                        <span className="selfie-add__hint">Kamera depan atau galeri. Fotomu tampil di kartu bersama ucapan.</span>
                      </span>
                    </button>
                  ) : (
                    <div className="selfie-card">
                      <PolaroidThumb src={foto.preview} dim={foto.status === 'gagal'} />
                      <div className="selfie-card__body">
                        {foto.status === 'mengunggah' && (
                          <>
                            <span className="selfie-card__title">{foto.preview ? 'Mengompres dan mengunggah…' : 'Menyiapkan foto…'}</span>
                            <div className="progress" role="progressbar" aria-label="Unggahan foto" aria-valuemin={0} aria-valuemax={100} aria-valuenow={persen}>
                              <div className="progress__bar" style={{ width: `${persen}%` }} />
                            </div>
                            <span className="selfie-card__hint">{persen}% · Kamu bisa lanjut menulis.</span>
                          </>
                        )}
                        {foto.status === 'siap' && (
                          <>
                            <span className="selfie-card__title">
                              <CheckIcon /> Selfie terpasang
                            </span>
                            <span className="selfie-card__hint">Fotomu tampil di layar gereja setelah diperiksa tim multimedia.</span>
                          </>
                        )}
                        {foto.status === 'gagal' && (
                          <>
                            <span className="selfie-card__title selfie-card__title--error" role="alert">Foto belum terunggah.</span>
                            <span className="selfie-card__hint">{foto.error} Ucapanmu tetap bisa dikirim tanpa foto.</span>
                          </>
                        )}
                        <div className="selfie-card__actions">
                          {foto.status === 'siap' && (
                            <>
                              <button type="button" className="text-btn" disabled={sending} onClick={() => inputRef.current?.click()}>Ganti foto</button>
                              <button type="button" className="text-btn" disabled={sending} onClick={hapusFoto}>Hapus</button>
                            </>
                          )}
                          {foto.status === 'mengunggah' && (
                            <button type="button" className="text-btn" onClick={hapusFoto}>{sending ? 'Kirim tanpa foto' : 'Batal'}</button>
                          )}
                          {foto.status === 'gagal' && (
                            <>
                              <button type="button" className="text-btn" onClick={cobaLagiFoto}>{blobRef.current ? 'Coba lagi' : 'Pilih foto lain'}</button>
                              <button type="button" className="text-btn" onClick={hapusFoto}>Kirim tanpa foto</button>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </section>
              ) : (
                selfieInfo && (
                  <div className="moderasi-note moderasi-note--teks" role="status">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <circle cx="12" cy="12" r="9" />
                      <path d="M12 8 v4.5 M12 16 h.01" />
                    </svg>
                    <span>{selfieInfo}</span>
                  </div>
                )
              )}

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
                  <span>{menungguFoto ? 'Menunggu foto selesai…' : 'Mengirim…'}</span>
                </button>
              ) : (
                <button type="submit" className="btn btn--primary">
                  {status === 'gagal' ? 'Coba lagi' : 'Kirim ucapan'}
                </button>
              )}
            </form>
          ) : (
            <div className="done" role="status">
              <Envelope foto={moderasi && berfoto ? foto.preview : null} />
              <div className="done__text">
                {moderasi === 'otomatis' ? (
                  <h1 className="title title--done">Ucapanmu belum bisa ditampilkan.</h1>
                ) : (
                  <>
                    <h1 className="title title--done">Ucapanmu sudah masuk antrean. Selamat Natal!</h1>
                    <p className="muted">
                      {!moderasi
                        ? 'Nantikan namamu tampil di layar gereja.'
                        : berfoto
                          ? 'Ucapan dan fotomu tampil di layar setelah disetujui.'
                          : 'Ucapanmu tampil di layar setelah disetujui.'}
                    </p>
                  </>
                )}
              </div>

              {moderasi && <ModerasiNote status={moderasi} berfoto={berfoto} />}
              {namaPengganti && (
                <div className="moderasi-note moderasi-note--teks" aria-live="polite">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <circle cx="12" cy="12" r="9" />
                    <path d="M12 8 v4.5 M12 16 h.01" />
                  </svg>
                  <span>Namamu ditampilkan sebagai “{namaPengganti}” karena mengandung kata yang kurang pantas.</span>
                </div>
              )}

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

const MODERASI_TEKS = {
  menunggu: 'Sedang diperiksa tim multimedia. Biasanya kurang dari satu menit.',
  tampil: 'Disetujui! Ucapan dan fotomu sudah tampil di layar gereja.',
  teks: 'Ucapanmu tampil di layar tanpa foto.',
  sembunyi: 'Ucapan ini tidak ditampilkan oleh tim multimedia.',
  otomatis: 'Ucapan ini tidak ditampilkan karena mengandung kata yang kurang pantas. Yuk tulis ucapan lain yang membangun.'
};

function ModerasiNote({ status, berfoto }) {
  const teks = status === 'tampil' && !berfoto ? 'Disetujui! Ucapanmu sudah tampil di layar gereja.' : MODERASI_TEKS[status];
  return (
    <div className={`moderasi-note moderasi-note--${status}`} aria-live="polite">
      {status === 'tampil' ? (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5 l4.5 4.5 L19 7" /></svg>
      ) : (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          {status === 'menunggu' ? <path d="M12 7 v5 l3 2" /> : <path d="M12 8 v4.5 M12 16 h.01" />}
        </svg>
      )}
      <span>{teks}</span>
    </div>
  );
}

function PolaroidThumb({ src, dim }) {
  return (
    <div className={`polaroid-thumb${dim ? ' polaroid-thumb--dim' : ''}`}>
      {src ? (
        <img src={src} alt="Pratinjau selfie" width="64" height="64" />
      ) : (
        <svg width="64" height="64" viewBox="0 0 64 64" aria-hidden="true">
          <rect width="64" height="64" fill="#E7D3AE" />
          <circle cx="32" cy="25" r="11" fill="#B9965D" />
          <path d="M10 64 C12 46 52 46 54 64 Z" fill="#B9965D" />
        </svg>
      )}
    </div>
  );
}

function CameraIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 8 h3 l1.6 -2.2 h6.8 L17 8 h3 v11 h-16 z" />
      <circle cx="12" cy="13.2" r="3.4" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#2F6A55" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12.5 l4.5 4.5 L19 7" />
    </svg>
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

/** Amplop bercap bintang; bila ada selfie, polaroid-nya menyembul dari balik amplop. */
function Envelope({ foto }) {
  const dy = foto ? 20 : 0;
  return (
    <svg width="160" height={foto ? 134 : 118} viewBox={`0 0 200 ${148 + dy}`} aria-hidden="true">
      {foto && (
        <g transform="translate(62,6) rotate(-6 38 44)">
          <rect x="0" y="0" width="76" height="88" fill="#FFFFFF" stroke="#D9C9A4" strokeWidth="1.5" />
          <image href={foto} x="7" y="7" width="62" height="62" preserveAspectRatio="xMidYMid slice" />
        </g>
      )}
      <g transform={`translate(0,${dy})`}>
        <rect x="10" y="26" width="180" height="112" rx="4" fill="#F1DFBC" stroke="#C3A46A" strokeWidth="2" />
        <path d="M12 136 L84 80 M188 136 L116 80" fill="none" stroke="#C3A46A" strokeWidth="2" />
        <path d="M12 28 L100 90 L188 28 Z" fill="#E8D0A0" stroke="#C3A46A" strokeWidth="2" strokeLinejoin="round" />
        <circle cx="100" cy="90" r="21" fill="#842D40" stroke="#842D40" strokeWidth="6" strokeDasharray="0 6.6" strokeLinecap="round" />
        <circle cx="100" cy="90" r="15.5" fill="none" stroke="#D6B779" strokeWidth="1" />
        <g transform="translate(86,76) scale(0.28)">
          <polygon points={STAR_POINTS} fill="#D6B779" />
        </g>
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
