import { db } from "./db";
import { join } from "path";
import { existsSync } from "fs";

const PORT = Number(process.env.PORT ?? 3000);
const ADMIN_PIN = process.env.ADMIN_PIN ?? "123456";
const DOOR_OPEN_MS = Number(process.env.DOOR_OPEN_MS ?? 5000);
const MAX_ATTEMPTS = 5;
const LOCKOUT_MS = 5 * 60 * 1000; // 5 menit

// ── Rate limiting (in-memory) ─────────────────────────────
const failures = new Map<string, { count: number; until?: number }>();

function getIp(req: Request): string {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    req.headers.get("x-real-ip") ??
    "0.0.0.0"
  );
}

function checkLock(ip: string): { locked: boolean; remaining?: number } {
  const e = failures.get(ip);
  if (!e?.until) return { locked: false };
  if (Date.now() >= e.until) {
    failures.delete(ip);
    return { locked: false };
  }
  return { locked: true, remaining: Math.ceil((e.until - Date.now()) / 1000) };
}

function addFailure(ip: string) {
  const e = failures.get(ip) ?? { count: 0 };
  e.count++;
  if (e.count >= MAX_ATTEMPTS) e.until = Date.now() + LOCKOUT_MS;
  failures.set(ip, e);
}

function clearFailures(ip: string) {
  failures.delete(ip);
}

// ── Static file server ────────────────────────────────────
const PUBLIC_DIR = join(import.meta.dir, "../public");
const MIME: Record<string, string> = {
  html: "text/html; charset=utf-8",
  js: "application/javascript",
  css: "text/css",
  ico: "image/x-icon",
  png: "image/png",
  svg: "image/svg+xml",
};

function staticFile(urlPath: string): Response | null {
  const rel = urlPath.replace(/^\/+/, "").replace(/\.\./g, "");
  const full = join(PUBLIC_DIR, rel);
  if (!full.startsWith(PUBLIC_DIR))
    return new Response("Forbidden", { status: 403 });
  if (!existsSync(full)) return null;
  const ext = full.split(".").pop() ?? "";
  return new Response(Bun.file(full), {
    headers: {
      "Content-Type": MIME[ext] ?? "application/octet-stream",
      "Cache-Control": "no-store",
      "X-Frame-Options": "SAMEORIGIN",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

// ── JSON helper ───────────────────────────────────────────
function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

// ── GPIO door unlock ──────────────────────────────────────
let doorTimer: ReturnType<typeof setTimeout> | null = null;
async function unlockDoor() {
  if (process.env.GPIO_ENABLED !== "true") return;
  const pin = process.env.GPIO_PIN ?? "17";
  try {
    try {
      await Bun.write(`/sys/class/gpio/export`, pin);
    } catch {}
    await new Promise((r) => setTimeout(r, 50));
    await Bun.write(`/sys/class/gpio/gpio${pin}/direction`, "out");
    await Bun.write(`/sys/class/gpio/gpio${pin}/value`, "1");
    if (doorTimer) clearTimeout(doorTimer);
    doorTimer = setTimeout(async () => {
      try {
        await Bun.write(`/sys/class/gpio/gpio${pin}/value`, "0");
      } catch {}
    }, DOOR_OPEN_MS);
  } catch (e) {
    console.warn("[GPIO] Tidak tersedia:", e);
  }
}

// ── Server ────────────────────────────────────────────────
Bun.serve({
  port: PORT,
  async fetch(req) {
    const url = new URL(req.url);
    const path = url.pathname;
    const method = req.method;
    const ip = getIp(req);

    // ── Static files ─────────────────────────────────────
    if (method === "GET") {
      if (path === "/" || path === "/index.html")
        return (
          staticFile("index.html") ?? new Response("Not Found", { status: 404 })
        );
      if (path === "/admin" || path === "/admin.html")
        return (
          staticFile("admin.html") ?? new Response("Not Found", { status: 404 })
        );
      const sf = staticFile(path);
      if (sf) return sf;
    }

    // ── POST /api/verify ──────────────────────────────────
    if (method === "POST" && path === "/api/verify") {
      const lock = checkLock(ip);
      if (lock.locked)
        return json(
          {
            status: "locked",
            message: `Terlalu banyak percobaan. Coba lagi dalam ${lock.remaining}s.`,
            remaining: lock.remaining,
          },
          429,
        );

      let body: any;
      try {
        body = await req.json();
      } catch {
        return json({ error: "Request tidak valid" }, 400);
      }

      const { pin, rfid_uid } = body ?? {};

      // ── RFID path ─────────────────────────────────────────
      if (rfid_uid !== undefined) {
        const uid = String(rfid_uid).trim().toUpperCase();
        if (!/^[0-9A-F]{4,32}$/.test(uid))
          return json({ error: "Format RFID tidak valid" }, 400);

        const rfidUser = db
          .query<
            { id: number; name: string; status: string },
            [string]
          >("SELECT id, name, status FROM users WHERE rfid_uid = ?")
          .get(uid);

        if (!rfidUser) {
          addFailure(ip);
          db.run(
            "INSERT INTO access_logs(user_id,name,status,ip_address) VALUES(?,?,?,?)",
            [null, `RFID:${uid}`, "denied", ip],
          );
          const entry = failures.get(ip);
          const attemptsLeft = Math.max(0, MAX_ATTEMPTS - (entry?.count ?? 0));
          return json(
            {
              status: "denied",
              message: "Kartu RFID tidak terdaftar",
              attemptsLeft,
            },
            401,
          );
        }

        if (rfidUser.status === "revoked") {
          addFailure(ip);
          db.run(
            "INSERT INTO access_logs(user_id,name,status,ip_address) VALUES(?,?,?,?)",
            [rfidUser.id, rfidUser.name, "revoked", ip],
          );
          return json(
            {
              status: "revoked",
              message: `Akses dicabut: ${rfidUser.name}`,
              name: rfidUser.name,
            },
            403,
          );
        }

        clearFailures(ip);
        db.run(
          "INSERT INTO access_logs(user_id,name,status,ip_address) VALUES(?,?,?,?)",
          [rfidUser.id, rfidUser.name, "granted", ip],
        );
        unlockDoor();
        return json({
          status: "granted",
          message: `Selamat datang, ${rfidUser.name}!`,
          name: rfidUser.name,
          duration: DOOR_OPEN_MS,
        });
      }

      // ── PIN path ─────────────────────────────────────────
      if (typeof pin !== "string" || !/^\d{4,12}$/.test(pin))
        return json({ error: "PIN harus 4–12 digit angka" }, 400);

      const users = db
        .query<
          { id: number; name: string; pin_hash: string; status: string },
          []
        >("SELECT id, name, pin_hash, status FROM users")
        .all();

      let found: (typeof users)[0] | null = null;
      for (const u of users) {
        if (await Bun.password.verify(pin, u.pin_hash)) {
          found = u;
          break;
        }
      }

      if (!found) {
        addFailure(ip);
        db.run(
          "INSERT INTO access_logs(user_id,name,status,ip_address) VALUES(?,?,?,?)",
          [null, "Unknown", "denied", ip],
        );
        const entry = failures.get(ip);
        const attemptsLeft = Math.max(0, MAX_ATTEMPTS - (entry?.count ?? 0));
        return json(
          { status: "denied", message: "PIN tidak valid", attemptsLeft },
          401,
        );
      }

      if (found.status === "revoked") {
        addFailure(ip);
        db.run(
          "INSERT INTO access_logs(user_id,name,status,ip_address) VALUES(?,?,?,?)",
          [found.id, found.name, "revoked", ip],
        );
        return json(
          {
            status: "revoked",
            message: `Akses dicabut: ${found.name}`,
            name: found.name,
          },
          403,
        );
      }

      clearFailures(ip);
      db.run(
        "INSERT INTO access_logs(user_id,name,status,ip_address) VALUES(?,?,?,?)",
        [found.id, found.name, "granted", ip],
      );
      unlockDoor();
      return json({
        status: "granted",
        message: `Selamat datang, ${found.name}!`,
        name: found.name,
        duration: DOOR_OPEN_MS,
      });
    }

    // ── POST /api/admin/login ─────────────────────────────
    if (method === "POST" && path === "/api/admin/login") {
      let body: any;
      try {
        body = await req.json();
      } catch {
        return json({ error: "Request tidak valid" }, 400);
      }
      if (body?.pin === ADMIN_PIN) return json({ success: true });
      return json({ error: "PIN admin salah" }, 401);
    }

    // ── Admin auth guard ──────────────────────────────────
    if (path.startsWith("/api/admin/")) {
      const provided = req.headers.get("x-admin-pin");
      if (provided !== ADMIN_PIN) return json({ error: "Unauthorized" }, 401);
    }

    // ── GET /api/admin/users ──────────────────────────────
    if (method === "GET" && path === "/api/admin/users") {
      const rows = db
        .query<
          { id: number; name: string; status: string; created_at: string },
          []
        >("SELECT id, name, status, rfid_uid, created_at FROM users ORDER BY created_at DESC")
        .all();
      return json(rows);
    }

    // ── POST /api/admin/users ─────────────────────────────
    if (method === "POST" && path === "/api/admin/users") {
      let body: any;
      try {
        body = await req.json();
      } catch {
        return json({ error: "Request tidak valid" }, 400);
      }

      const name = String(body?.name ?? "").trim();
      const pin = String(body?.pin ?? "");

      if (name.length < 2 || name.length > 100)
        return json({ error: "Nama harus 2–100 karakter" }, 400);
      if (!/^\d{4,12}$/.test(pin))
        return json({ error: "PIN harus 4–12 digit angka" }, 400);

      const pinHash = await Bun.password.hash(pin);
      const res = db.run("INSERT INTO users(name, pin_hash) VALUES(?,?)", [
        name,
        pinHash,
      ]);
      return json(
        { id: Number(res.lastInsertRowid), name, status: "active" },
        201,
      );
    }

    // ── PATCH /api/admin/users/:id/revoke ────────────────
    const revokeM = /^\/api\/admin\/users\/(\d+)\/revoke$/.exec(path);
    if (method === "PATCH" && revokeM) {
      db.run(
        "UPDATE users SET status='revoked', updated_at=datetime('now') WHERE id=?",
        [Number(revokeM[1])],
      );
      return json({ success: true });
    }

    // ── PATCH /api/admin/users/:id/restore ───────────────
    const restoreM = /^\/api\/admin\/users\/(\d+)\/restore$/.exec(path);
    if (method === "PATCH" && restoreM) {
      db.run(
        "UPDATE users SET status='active', updated_at=datetime('now') WHERE id=?",
        [Number(restoreM[1])],
      );
      return json({ success: true });
    }

    // ── DELETE /api/admin/users/:id ───────────────────────
    const deleteM = /^\/api\/admin\/users\/(\d+)$/.exec(path);
    if (method === "DELETE" && deleteM) {
      db.run("DELETE FROM users WHERE id=?", [Number(deleteM[1])]);
      return json({ success: true });
    }
    // ── PUT /api/admin/users/:id/rfid ─────────────────────────
    const rfidM = /^\/api\/admin\/users\/(\d+)\/rfid$/.exec(path);
    if (method === "PUT" && rfidM) {
      let body: any;
      try {
        body = await req.json();
      } catch {
        return json({ error: "Request tidak valid" }, 400);
      }
      const rfid_uid = String(body?.rfid_uid ?? "")
        .trim()
        .toUpperCase();
      if (!/^[0-9A-F]{4,32}$/.test(rfid_uid))
        return json(
          { error: "Format RFID tidak valid (hex, 4–32 karakter)" },
          400,
        );

      const conflict = db
        .query<
          { id: number },
          [string, number]
        >("SELECT id FROM users WHERE rfid_uid = ? AND id != ?")
        .get(rfid_uid, Number(rfidM[1]));
      if (conflict)
        return json(
          { error: "Kartu RFID sudah terdaftar untuk pengguna lain" },
          409,
        );

      db.run(
        "UPDATE users SET rfid_uid = ?, updated_at = datetime('now') WHERE id = ?",
        [rfid_uid, Number(rfidM[1])],
      );
      return json({ success: true, rfid_uid });
    }

    // ── DELETE /api/admin/users/:id/rfid ──────────────────────
    if (method === "DELETE" && rfidM) {
      db.run(
        "UPDATE users SET rfid_uid = NULL, updated_at = datetime('now') WHERE id = ?",
        [Number(rfidM[1])],
      );
      return json({ success: true });
    }
    // ── GET /api/admin/logs ───────────────────────────────
    if (method === "GET" && path === "/api/admin/logs") {
      const limit = Math.min(Number(url.searchParams.get("limit") ?? 100), 500);
      const rows = db
        .query<
          {
            id: number;
            name: string;
            status: string;
            ip_address: string;
            created_at: string;
          },
          [number]
        >(
          "SELECT id, name, status, ip_address, created_at FROM access_logs ORDER BY created_at DESC LIMIT ?",
        )
        .all(limit);
      return json(rows);
    }

    // ── GET /api/status ───────────────────────────────────
    if (method === "GET" && path === "/api/status") {
      const total =
        db.query<{ c: number }, []>("SELECT COUNT(*) c FROM users").get()?.c ??
        0;
      const active =
        db
          .query<
            { c: number },
            []
          >("SELECT COUNT(*) c FROM users WHERE status='active'")
          .get()?.c ?? 0;
      const today =
        db
          .query<
            { c: number },
            []
          >("SELECT COUNT(*) c FROM access_logs WHERE DATE(created_at)=DATE('now')")
          .get()?.c ?? 0;
      const granted =
        db
          .query<
            { c: number },
            []
          >("SELECT COUNT(*) c FROM access_logs WHERE DATE(created_at)=DATE('now') AND status='granted'")
          .get()?.c ?? 0;
      return json({
        total,
        active,
        revoked: total - active,
        today,
        granted,
        denied: today - granted,
        uptime: Math.floor(process.uptime()),
      });
    }

    return json({ error: "Not Found" }, 404);
  },
});

console.log(`🔐 DorLock berjalan di  http://localhost:${PORT}`);
console.log(`🛠  Admin panel:         http://localhost:${PORT}/admin`);
