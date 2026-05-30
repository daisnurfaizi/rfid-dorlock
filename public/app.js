// ── DorLock Kiosk App ─────────────────────────────────────
const MAX_LEN = 6;
const INACTIVITY_MS = 30_000;
const IDLE_SCREEN_MS = 60_000; // 60s of inactivity → idle screen

let pin = "";
let processing = false;
let resetTimer = null;
let idleTimer = null;
let idleScreenTimer = null;
let idleScreenVisible = false;
let _idleClockTimer = null;

const sounds = new DoorLockSounds();

// Aktifkan audio saat pertama kali interaksi
document.addEventListener("pointerdown", () => sounds.init(), { once: true });
document.addEventListener("keydown", () => sounds.init(), { once: true });

// ── Jam ──────────────────────────────────────────────────
const DAYS = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
];

function updateClock() {
  const n = new Date();
  const hh = String(n.getHours()).padStart(2, "0");
  const mm = String(n.getMinutes()).padStart(2, "0");
  const ss = String(n.getSeconds()).padStart(2, "0");
  document.getElementById("clock-time").textContent = `${hh}:${mm}:${ss}`;
  document.getElementById("clock-date").textContent =
    `${DAYS[n.getDay()]}, ${n.getDate()} ${MONTHS[n.getMonth()]} ${n.getFullYear()}`;
}
setInterval(updateClock, 1000);
updateClock();

// ── Text-to-Speech ────────────────────────────────────────
const tts = (() => {
  const synth = window.speechSynthesis;
  let voices = [];
  const load = () => { voices = synth?.getVoices() ?? []; };
  load();
  if (synth) synth.onvoiceschanged = load;
  return {
    speak(text, interrupt = true) {
      if (!synth) return;
      if (interrupt) synth.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang   = "id-ID";
      u.rate   = 1.05;
      u.pitch  = 1.0;
      u.volume = 1.0;
      const idVoice = voices.find((v) => v.lang.startsWith("id"));
      if (idVoice) u.voice = idVoice;
      synth.speak(u);
    },
  };
})();

// ── Weather (Open-Meteo, no API key) ──────────────────────
const WMO_ICON = {
  0: "☀️", 1: "🌤️", 2: "⛅", 3: "☁️",
  45: "🌫️", 48: "🌫️",
  51: "🌦️", 53: "🌦️", 55: "🌧️",
  61: "🌧️", 63: "🌧️", 65: "🌧️",
  71: "🌨️", 73: "🌨️", 75: "❄️",
  80: "🌦️", 81: "🌧️", 82: "⛈️",
  85: "🌨️", 86: "❄️",
  95: "⛈️", 96: "⛈️", 99: "⛈️",
};

const WMO_DESC = {
  0: "Cerah", 1: "Cerah Berawan", 2: "Berawan", 3: "Mendung",
  45: "Berkabut", 48: "Kabut",
  51: "Gerimis Ringan", 53: "Gerimis", 55: "Gerimis Lebat",
  61: "Hujan Ringan", 63: "Hujan", 65: "Hujan Lebat",
  71: "Salju Ringan", 73: "Salju", 75: "Salju Lebat",
  80: "Hujan Lokal", 81: "Hujan Deras", 82: "Hujan Sangat Deras",
  85: "Hujan Salju", 86: "Hujan Salju Lebat",
  95: "Badai Petir", 96: "Badai + Es", 99: "Badai Lebat",
};

let _weather = null;

async function fetchWeather() {
  try {
    const locR = await fetch("https://ipapi.co/json/");
    const loc  = await locR.json();
    const lat  = loc.latitude  ?? -6.2088;
    const lon  = loc.longitude ?? 106.8456;
    const city = loc.city      ?? "Jakarta";
    const wxR  = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
      `&current=temperature_2m,weather_code,wind_speed_10m&timezone=auto`,
    );
    const wx = await wxR.json();
    const c  = wx.current;
    _weather = {
      temp: Math.round(c.temperature_2m),
      code: c.weather_code,
      wind: Math.round(c.wind_speed_10m * 3.6),
      city,
    };
    _applyWeather();
  } catch { /* silent – no internet or API down */ }
}

function _applyWeather() {
  if (!_weather) return;
  const $ = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  $("idle-weather-icon", WMO_ICON[_weather.code] ?? "🌡️");
  $("idle-weather-temp", `${_weather.temp}°C`);
  $("idle-weather-desc", WMO_DESC[_weather.code] ?? "Tidak diketahui");
  $("idle-weather-city", _weather.city);
  $("idle-weather-wind", `💨 ${_weather.wind} km/j`);
}

fetchWeather();
setInterval(fetchWeather, 600_000);

// ── Idle Screen ───────────────────────────────────────────
const MONTHS_LONG = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

function showIdleScreen() {
  if (idleScreenVisible) return;
  idleScreenVisible = true;
  document.getElementById("idle-screen").classList.add("visible");
  _tickIdleClock();
  _applyWeather();
}

function hideIdleScreen() {
  if (!idleScreenVisible) return;
  idleScreenVisible = false;
  document.getElementById("idle-screen").classList.remove("visible");
  clearTimeout(_idleClockTimer);
}

function _tickIdleClock() {
  const timeEl = document.getElementById("idle-time");
  const dateEl = document.getElementById("idle-date");
  if (!timeEl) return;
  const n = new Date();
  timeEl.textContent = n.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
  dateEl.textContent =
    `${DAYS[n.getDay()]}, ${n.getDate()} ${MONTHS_LONG[n.getMonth()]} ${n.getFullYear()}`;
  _idleClockTimer = setTimeout(_tickIdleClock, 1000);
}

// ── PIN display ──────────────────────────────────────────
function renderPin(errorState = false) {
  for (let i = 0; i < MAX_LEN; i++) {
    const d = document.getElementById(`d${i}`);
    d.classList.toggle("filled", i < pin.length);
    d.classList.toggle("error", errorState && i < pin.length);
    d.classList.remove("shake");
  }
  if (errorState) {
    requestAnimationFrame(() => {
      for (let i = 0; i < pin.length; i++)
        document.getElementById(`d${i}`).classList.add("shake");
    });
  }
}

// ── Input ────────────────────────────────────────────────
function addDigit(d) {
  if (processing || pin.length >= MAX_LEN) return;
  pin += d;
  sounds.keyPress();
  renderPin();
  resetIdle();
  if (pin.length === MAX_LEN) setTimeout(submitPin, 220);
}

function clearPin() {
  if (processing) return;
  sounds.clear();
  pin = "";
  renderPin();
  resetIdle();
}

function resetIdle() {
  clearTimeout(idleTimer);
  clearTimeout(idleScreenTimer);
  if (pin.length > 0) idleTimer = setTimeout(clearPin, INACTIVITY_MS);
  idleScreenTimer = setTimeout(showIdleScreen, IDLE_SCREEN_MS);
}

// ── Submit ───────────────────────────────────────────────
async function submitPin() {
  if (processing || pin.length === 0) return;
  processing = true;
  clearTimeout(idleTimer);
  clearTimeout(idleScreenTimer);

  const current = pin;
  pin = "";
  renderPin();

  try {
    const res = await fetch("/api/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pin: current }),
    });
    const data = await res.json();

    switch (data.status) {
      case "granted":
        sounds.granted();
        tts.speak(data.message);
        showOverlay(
          "granted",
          "AKSES DIBERIKAN",
          data.message,
          data.duration ?? 5000,
        );
        break;
      case "denied":
        sounds.denied();
        tts.speak("Akses ditolak");
        renderPin(true);
        showOverlay(
          "denied",
          "AKSES DITOLAK",
          data.message ?? "PIN tidak valid",
          3000,
        );
        setAttemptsBar(data.attemptsLeft);
        break;
      case "revoked":
        sounds.revoked();
        tts.speak("Akses dicabut");
        renderPin(true);
        showOverlay("revoked", "AKSES DICABUT", data.message, 4000);
        break;
      case "locked":
        sounds.locked();
        tts.speak("Sistem terkunci. Terlalu banyak percobaan gagal.");
        showOverlay(
          "locked",
          "SISTEM TERKUNCI",
          data.message,
          (data.remaining ?? 300) * 1000,
          true,
        );
        break;
    }
  } catch {
    sounds.denied();
    showOverlay("denied", "KONEKSI GAGAL", "Periksa koneksi server.", 3000);
  } finally {
    processing = false;
  }
}

// ── Overlay ──────────────────────────────────────────────
const SVG = {
  check: `<path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/>`,
  cross: `<path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/>`,
  warn: `<path d="M12 2L1 21h22zm0 3.46L20.04 19H3.96zM11 10v4h2v-4zm0 6v2h2v-2z"/>`,
  lock: `<path d="M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zM9 8V6c0-1.66 1.34-3 3-3s3 1.34 3 3v2H9z"/>`,
};

const iconFor = {
  granted: "check",
  denied: "cross",
  revoked: "warn",
  locked: "lock",
};

function showOverlay(type, title, message, duration, noAutoClose = false) {
  const overlay = document.getElementById("status-overlay");
  const svgEl = document.getElementById("status-svg");
  const titleEl = document.getElementById("status-title");
  const msgEl = document.getElementById("status-message");
  const timerEl = document.getElementById("status-timer");
  const progressEl = document.getElementById("status-progress");

  overlay.className = `status-overlay ${type} show`;
  svgEl.innerHTML = SVG[iconFor[type]];
  titleEl.textContent = title;
  msgEl.textContent = message;

  if (resetTimer) clearTimeout(resetTimer);

  if (noAutoClose) {
    timerEl.textContent = "";
    return;
  }

  // Progress bar + countdown
  let remaining = Math.ceil(duration / 1000);
  timerEl.textContent = `Menutup dalam ${remaining}s`;
  progressEl.style.transition = "none";
  progressEl.style.width = "100%";

  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      progressEl.style.transition = `width ${duration}ms linear`;
      progressEl.style.width = "0%";
    });
  });

  const countdown = setInterval(() => {
    remaining--;
    timerEl.textContent = remaining > 0 ? `Menutup dalam ${remaining}s` : "";
    if (remaining <= 0) clearInterval(countdown);
  }, 1000);

  resetTimer = setTimeout(() => {
    overlay.classList.remove("show");
    clearInterval(countdown);
    timerEl.textContent = "";
    progressEl.style.width = "0%";
    resetIdle();
  }, duration);
}

// ── Attempts indicator ───────────────────────────────────
function setAttemptsBar(left) {
  const bar = document.getElementById("attempts-bar");
  if (left === undefined) return;
  bar.innerHTML = "";
  const used = MAX_LEN - left; // using MAX_ATTEMPTS=5
  for (let i = 0; i < 5; i++) {
    const d = document.createElement("div");
    d.className = "attempt-pip" + (i < 5 - left ? " used" : "");
    bar.appendChild(d);
  }
}

// ── Keypad handlers ──────────────────────────────────────
document.querySelectorAll(".key").forEach((btn) => {
  btn.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    const k = btn.dataset.key;
    btn.classList.add("pressed");
    setTimeout(() => btn.classList.remove("pressed"), 140);
    if (k === "clear") clearPin();
    else if (k === "enter") submitPin();
    else addDigit(k);
  });
});

// ── RFID (USB HID keyboard-emulation readers) ─────────────
let rfidBuf   = "";
let rfidMode  = false;
let rfidPrev0 = "";   // first digit pending classification
let kbdPrevMs = 0;
const RFID_MS = 60;   // USB HID readers type faster than this between chars

async function submitRfid(uid) {
  if (processing) return;
  processing = true;
  clearTimeout(idleTimer);
  clearTimeout(idleScreenTimer);
  flashRfidIndicator();
  try {
    const res = await fetch("/api/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rfid_uid: uid }),
    });
    const data = await res.json();
    switch (data.status) {
      case "granted":
        sounds.granted();
        tts.speak(data.message);
        showOverlay("granted", "AKSES DIBERIKAN", data.message, data.duration ?? 5000);
        break;
      case "denied":
        sounds.denied();
        tts.speak("Kartu RFID tidak terdaftar");
        showOverlay("denied", "AKSES DITOLAK", data.message ?? "Kartu tidak terdaftar", 3000);
        setAttemptsBar(data.attemptsLeft);
        break;
      case "revoked":
        sounds.revoked();
        tts.speak("Akses dicabut");
        showOverlay("revoked", "AKSES DICABUT", data.message, 4000);
        break;
      case "locked":
        sounds.locked();
        tts.speak("Sistem terkunci. Terlalu banyak percobaan gagal.");
        showOverlay("locked", "SISTEM TERKUNCI", data.message, (data.remaining ?? 300) * 1000, true);
        break;
    }
  } catch {
    sounds.denied();
    showOverlay("denied", "KONEKSI GAGAL", "Periksa koneksi server.", 3000);
  } finally {
    processing = false;
  }
}

function flashRfidIndicator() {
  const el = document.getElementById("rfid-indicator");
  if (!el) return;
  el.classList.add("scanning");
  setTimeout(() => el.classList.remove("scanning"), 1800);
}

// ── Keyboard fisik + RFID reader ──────────────────────────
document.addEventListener("keydown", (e) => {
  sounds.init();
  if (idleScreenVisible) {
    hideIdleScreen();
    idleScreenTimer = setTimeout(showIdleScreen, IDLE_SCREEN_MS);
  }
  const now = Date.now();
  const gap = now - kbdPrevMs;
  kbdPrevMs = now;
  const k = e.key;

  if (k === "Enter") {
    if (rfidMode && rfidBuf.length >= 4) {
      submitRfid(rfidBuf.toUpperCase());
    } else {
      submitPin();
    }
    rfidBuf = ""; rfidMode = false; rfidPrev0 = "";
    return;
  }

  if (k === "Backspace" || k === "Delete") {
    rfidBuf = ""; rfidMode = false; rfidPrev0 = "";
    clearPin();
    return;
  }
  if (k === "Escape") {
    rfidBuf = ""; rfidMode = false; rfidPrev0 = "";
    clearPin();
    return;
  }
  if (k.length !== 1) return;

  const isHex  = /[A-Fa-f]/i.test(k);
  const isFast = gap < RFID_MS;

  if (isHex) {
    // Hex char → definitely RFID; recover first pending digit if any
    if (!rfidMode && rfidPrev0) {
      rfidBuf   = rfidPrev0;
      pin       = pin.slice(0, -1);
      renderPin();
      rfidPrev0 = "";
    }
    rfidMode = true;
    rfidBuf += k;
    return;
  }

  if (/\d/.test(k)) {
    if (rfidMode) {
      rfidBuf += k;
    } else if (isFast && rfidPrev0) {
      // Fast follow-up after pending digit → both are RFID chars
      rfidBuf   = rfidPrev0 + k;
      pin       = pin.slice(0, -1);
      renderPin();
      rfidPrev0 = "";
      rfidMode  = true;
    } else {
      // Slow digit → possibly PIN or first char of all-decimal RFID UID
      rfidPrev0 = k;
      addDigit(k);
    }
  }
});

// ── Touch-to-wake idle screen ─────────────────────────────
document.getElementById("idle-screen").addEventListener("pointerdown", () => {
  hideIdleScreen();
  idleScreenTimer = setTimeout(showIdleScreen, IDLE_SCREEN_MS);
});

// Show idle screen immediately on page load
showIdleScreen();
