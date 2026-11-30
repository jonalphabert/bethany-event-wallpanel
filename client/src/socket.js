import { io } from 'socket.io-client';

// Satu koneksi per tab. Development: lewat proxy Vite; production: server yang sama.
let socket = null;

export function getSocket() {
  if (!socket) socket = io({ transports: ['websocket', 'polling'] });
  return socket;
}

/** emit dengan ack dan batas waktu; selalu resolve, tidak pernah reject. */
export function emitWithAck(event, payload, timeoutMs = 8000) {
  return new Promise((resolve) => {
    getSocket()
      .timeout(timeoutMs)
      .emit(event, payload, (err, res) => {
        if (err) resolve({ ok: false, error: 'Koneksi terputus.', timeout: true });
        else resolve(res || { ok: false, error: 'Tidak ada balasan dari server.' });
      });
  });
}
