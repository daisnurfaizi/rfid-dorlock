// ── DorLock Admin Panel ───────────────────────────────────
let adminPin = null;
let activeTab = "users";
let refreshInterval = null;

// ── Login ─────────────────────────────────────────────────
const loginPin = new DoorLockSounds();
let loginPinStr = "";

document.addEventListener("pointerdown", () => loginPin.init(), { once: true });
document.addEventListener("keydown", () => loginPin.init(), { once: true });

function addLoginDigit(d) {
  if (loginPinStr.length >= 12) return;
  loginPinStr += d;
  loginPin.keyPress();
  renderLoginDots();
}

function clearLoginPin() {
  loginPin.clear();
  loginPinStr = "";
  renderLoginDots();
}

function renderLoginDots() {
  const dots = document.getElementById("login-dots");
  dots.innerHTML = "";
  for (let i = 0; i < Math.max(loginPinStr.length, 6); i++) {
    const d = document.createElement("div");
    d.className = "ldot" + (i < loginPinStr.length ? " filled" : "");
    dots.appendChild(d);
  }
}

async function submitAdminLogin() {
  if (loginPinStr.length === 0) return;
  const btn = document.getElementById("login-submit");
  btn.disabled = true;

  try {
    const res = await fetch("/api/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pin: loginPinStr }),
    });
    if (res.ok) {
      adminPin = loginPinStr;
      loginPinStr = "";
      document.getElementById("login-screen").style.display = "none";
      document.getElementById("admin-panel").style.display = "flex";
      loadAll();
      startAutoRefresh();
    } else {
      loginPin.denied();
      const errEl = document.getElementById("login-error");
      errEl.textContent = "PIN admin salah!";
      errEl.style.display = "block";
      setTimeout(() => {
        errEl.style.display = "none";
      }, 3000);
      loginPinStr = "";
      renderLoginDots();
    }
  } catch {
    loginPin.denied();
  } finally {
    btn.disabled = false;
  }
}

// Keypad login
document.querySelectorAll(".login-key").forEach((btn) => {
  btn.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    const k = btn.dataset.key;
    btn.classList.add("pressed");
    setTimeout(() => btn.classList.remove("pressed"), 140);
    if (k === "clear") clearLoginPin();
    else if (k === "enter") submitAdminLogin();
    else addLoginDigit(k);
  });
});

document.addEventListener("keydown", (e) => {
  if (document.getElementById("login-screen").style.display === "none") return;
  if (e.key >= "0" && e.key <= "9") addLoginDigit(e.key);
  else if (e.key === "Backspace") clearLoginPin();
  else if (e.key === "Enter") submitAdminLogin();
});

// ── Tabs ──────────────────────────────────────────────────
document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    activeTab = btn.dataset.tab;
    document
      .querySelectorAll(".tab-btn")
      .forEach((b) => b.classList.remove("active"));
    document
      .querySelectorAll(".tab-panel")
      .forEach((p) => p.classList.remove("active"));
    btn.classList.add("active");
    document.getElementById(`tab-${activeTab}`).classList.add("active");
    if (activeTab === "logs") loadLogs();
  });
});

// ── API helper ────────────────────────────────────────────
async function api(method, path, body) {
  const opts = {
    method,
    headers: {
      "Content-Type": "application/json",
      "X-Admin-Pin": adminPin,
    },
  };
  if (body) opts.body = JSON.stringify(body);
  const res = await fetch(path, opts);
  if (res.status === 401) {
    logout();
    throw new Error("Sesi berakhir");
  }
  return res;
}

// ── Load all data ─────────────────────────────────────────
async function loadAll() {
  await Promise.all([loadStats(), loadUsers()]);
}

// ── Stats ─────────────────────────────────────────────────
async function loadStats() {
  try {
    const res = await api("GET", "/api/status");
    const data = await res.json();
    document.getElementById("stat-total").textContent = data.total ?? 0;
    document.getElementById("stat-active").textContent = data.active ?? 0;
    document.getElementById("stat-revoked").textContent = data.revoked ?? 0;
    document.getElementById("stat-today").textContent = data.today ?? 0;
    document.getElementById("stat-granted").textContent = data.granted ?? 0;
    document.getElementById("stat-denied").textContent = data.denied ?? 0;
  } catch {}
}

// ── Users ─────────────────────────────────────────────────
async function loadUsers() {
  const tbody = document.getElementById("users-tbody");
  tbody.innerHTML = `<tr><td colspan="5" class="loading-row">Memuat...</td></tr>`;
  try {
    const res = await api("GET", "/api/admin/users");
    const users = await res.json();
    if (!users.length) {
      tbody.innerHTML = `<tr><td colspan="5" class="empty-row">Belum ada pengguna</td></tr>`;
      return;
    }
    tbody.innerHTML = users
      .map(
        (u) => `
      <tr class="${u.status === "revoked" ? "row-revoked" : ""}">
        <td><span class="mono">#${u.id}</span></td>
        <td>${escHtml(u.name)}</td>
        <td>
          <span class="badge badge-${u.status}">
            ${u.status === "active" ? "✓ Aktif" : "✗ Dicabut"}
          </span>
        </td>
        <td class="rfid-cell">${
          u.rfid_uid
            ? `<span class="rfid-uid-badge">${escHtml(u.rfid_uid)}</span>
             <button class="btn-action btn-rfid-remove" onclick="removeRfid(${u.id})">&#x2715; Hapus</button>`
            : `<button class="btn-action btn-rfid-enroll" onclick="openRfidModal(${u.id},'${escHtml(u.name)}')">+ Daftar</button>`
        }</td>
        <td>
          ${
            u.status === "active"
              ? `<button class="btn-action btn-revoke" onclick="revokeUser(${u.id})">Cabut</button>`
              : `<button class="btn-action btn-restore" onclick="restoreUser(${u.id})">Aktifkan</button>`
          }
          <button class="btn-action btn-delete" onclick="deleteUser(${u.id}, '${escHtml(u.name)}')">Hapus</button>
        </td>
      </tr>
    `,
      )
      .join("");
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="5" class="error-row">Gagal memuat: ${err.message}</td></tr>`;
  }
}

async function revokeUser(id) {
  await api("PATCH", `/api/admin/users/${id}/revoke`);
  loadUsers();
  loadStats();
}

async function restoreUser(id) {
  await api("PATCH", `/api/admin/users/${id}/restore`);
  loadUsers();
  loadStats();
}

async function deleteUser(id, name) {
  if (
    !confirm(`Hapus pengguna "${name}"? Tindakan ini tidak dapat dibatalkan.`)
  )
    return;
  await api("DELETE", `/api/admin/users/${id}`);
  loadUsers();
  loadStats();
}

// ── Add user form ─────────────────────────────────────────
document
  .getElementById("add-user-form")
  .addEventListener("submit", async (e) => {
    e.preventDefault();
    const nameEl = document.getElementById("new-name");
    const pinEl = document.getElementById("new-pin");
    const errEl = document.getElementById("add-error");
    const btn = e.target.querySelector("button[type=submit]");

    errEl.textContent = "";
    errEl.style.display = "none";
    btn.disabled = true;

    try {
      const res = await api("POST", "/api/admin/users", {
        name: nameEl.value.trim(),
        pin: pinEl.value.trim(),
      });
      const data = await res.json();
      if (!res.ok) {
        errEl.textContent = data.error ?? "Terjadi kesalahan";
        errEl.style.display = "block";
      } else {
        nameEl.value = "";
        pinEl.value = "";
        loadUsers();
        loadStats();
        showToast(`Pengguna "${data.name}" berhasil ditambahkan`);
      }
    } catch {
      errEl.textContent = "Gagal terhubung ke server";
      errEl.style.display = "block";
    } finally {
      btn.disabled = false;
    }
  });

// ── Logs ─────────────────────────────────────────────────
async function loadLogs() {
  const tbody = document.getElementById("logs-tbody");
  tbody.innerHTML = `<tr><td colspan="4" class="loading-row">Memuat...</td></tr>`;
  try {
    const res = await api("GET", "/api/admin/logs?limit=100");
    const logs = await res.json();
    if (!logs.length) {
      tbody.innerHTML = `<tr><td colspan="4" class="empty-row">Belum ada log</td></tr>`;
      return;
    }
    tbody.innerHTML = logs
      .map(
        (l) => `
      <tr>
        <td>${fmtDate(l.created_at)}</td>
        <td>${escHtml(l.name ?? "—")}</td>
        <td><span class="badge badge-${l.status}">${labelStatus(l.status)}</span></td>
        <td><span class="mono ip-addr">${escHtml(l.ip_address ?? "—")}</span></td>
      </tr>
    `,
      )
      .join("");
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="4" class="error-row">Gagal memuat: ${err.message}</td></tr>`;
  }
}

function labelStatus(s) {
  if (s === "granted") return "✓ Diberikan";
  if (s === "revoked") return "⚠ Dicabut";
  return "✗ Ditolak";
}

// ── Logout ────────────────────────────────────────────────
function logout() {
  adminPin = null;
  clearInterval(refreshInterval);
  document.getElementById("admin-panel").style.display = "none";
  document.getElementById("login-screen").style.display = "flex";
}
document.getElementById("logout-btn").addEventListener("click", logout);

// ── Auto refresh ──────────────────────────────────────────
function startAutoRefresh() {
  refreshInterval = setInterval(() => {
    loadStats();
    if (activeTab === "logs") loadLogs();
  }, 10_000);
}

// ── Utilities ─────────────────────────────────────────────
function escHtml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function fmtDate(s) {
  if (!s) return "—";
  const d = new Date(s.endsWith("Z") ? s : s + "Z");
  return d.toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

let toastTimer = null;
function showToast(msg) {
  const t = document.getElementById("toast");
  t.textContent = msg;
  t.classList.add("show");
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("show"), 3500);
}

// Init dots
renderLoginDots();

// ── RFID Enrollment ─────────────────────────────────────────
let rfidEnrollUserId = null;
let rfidCaptureTimer = null;

function openRfidModal(userId, userName) {
  rfidEnrollUserId = userId;
  document.getElementById("rfid-modal-username").textContent = userName;
  document.getElementById("rfid-scan-area").classList.remove("detected");
  document.getElementById("rfid-detected-uid").textContent = "";
  document.getElementById("rfid-save-btn").disabled = true;
  document.getElementById("rfid-capture-input").value = "";
  document.getElementById("rfid-modal").style.display = "flex";
  setTimeout(() => document.getElementById("rfid-capture-input").focus(), 150);
}

function closeRfidModal() {
  rfidEnrollUserId = null;
  clearTimeout(rfidCaptureTimer);
  document.getElementById("rfid-modal").style.display = "none";
}

function onRfidCaptureInput(e) {
  const raw = e.target.value.toUpperCase().replace(/[^0-9A-F]/g, "");
  e.target.value = raw;
  clearTimeout(rfidCaptureTimer);
  if (raw.length >= 4) {
    rfidCaptureTimer = setTimeout(() => detectRfidUid(raw), 250);
  }
}

function onRfidCaptureKeydown(e) {
  if (e.key === "Enter") {
    e.preventDefault();
    const raw = e.target.value.toUpperCase().replace(/[^0-9A-F]/g, "");
    if (raw.length >= 4) detectRfidUid(raw);
  }
}

function detectRfidUid(uid) {
  document.getElementById("rfid-scan-area").classList.add("detected");
  document.getElementById("rfid-detected-uid").textContent = uid;
  document.getElementById("rfid-save-btn").disabled = false;
  document.getElementById("rfid-capture-input").value = "";
  loginPin.keyPress();
}

async function saveRfid() {
  const uid = document.getElementById("rfid-detected-uid").textContent.trim();
  if (!uid || !rfidEnrollUserId) return;
  const btn = document.getElementById("rfid-save-btn");
  btn.disabled = true;
  try {
    const res = await api("PUT", `/api/admin/users/${rfidEnrollUserId}/rfid`, {
      rfid_uid: uid,
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error ?? "Gagal mendaftarkan kartu RFID");
      btn.disabled = false;
    } else {
      showToast("✓ Kartu RFID berhasil didaftarkan!");
      closeRfidModal();
      loadUsers();
    }
  } catch {
    showToast("Gagal terhubung ke server");
    btn.disabled = false;
  }
}

async function removeRfid(userId) {
  if (!confirm("Hapus kartu RFID dari pengguna ini?")) return;
  try {
    await api("DELETE", `/api/admin/users/${userId}/rfid`);
    showToast("✓ Kartu RFID berhasil dihapus");
    loadUsers();
  } catch {
    showToast("Gagal menghapus kartu RFID");
  }
}

document.getElementById("rfid-modal").addEventListener("click", (e) => {
  if (e.target === e.currentTarget) closeRfidModal();
});
