/**
 * DorLock Sound Engine — Web Audio API
 * Obsidian Guard palette tones
 */
class DoorLockSounds {
  constructor() {
    this._ctx = null;
  }

  /** Inisialisasi audio (harus dipanggil dari user gesture) */
  init() {
    if (this._ctx) return;
    this._ctx = new (window.AudioContext || window.webkitAudioContext)();
  }

  /** Buat satu nada */
  _beep(freq, type = "sine", duration = 0.1, vol = 0.25, delay = 0) {
    if (!this._ctx) return;
    const ctx = this._ctx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const t = ctx.currentTime + delay;

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);

    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(vol, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);

    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  /** Tombol angka ditekan */
  keyPress() {
    this._beep(880, "sine", 0.07, 0.2);
  }

  /** Tombol hapus */
  clear() {
    this._beep(440, "sine", 0.1, 0.15);
  }

  /** Akses diberikan — arpeggio C5-E5-G5-C6 */
  granted() {
    [523, 659, 784, 1047].forEach((f, i) =>
      this._beep(f, "sine", 0.2, 0.3, i * 0.11),
    );
  }

  /** Akses ditolak — buzzer menurun */
  denied() {
    this._beep(350, "square", 0.18, 0.22);
    this._beep(260, "square", 0.18, 0.22, 0.22);
  }

  /** Akses dicabut — tiga warning */
  revoked() {
    [400, 400, 400].forEach((f, i) =>
      this._beep(f, "square", 0.15, 0.22, i * 0.23),
    );
  }

  /** Sistem terkunci */
  locked() {
    this._beep(200, "sawtooth", 0.5, 0.18);
  }
}
