import { Database } from "bun:sqlite";
import { mkdirSync, existsSync } from "fs";
import { dirname } from "path";

const DB_PATH = process.env.DATABASE_PATH ?? "./data/dorlock.db";

const dir = dirname(DB_PATH);
if (!existsSync(dir)) mkdirSync(dir, { recursive: true });

export const db = new Database(DB_PATH, { create: true });

db.run("PRAGMA journal_mode = WAL");
db.run("PRAGMA foreign_keys = ON");
db.run("PRAGMA busy_timeout = 5000");

db.run(`
  CREATE TABLE IF NOT EXISTS users (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    name       TEXT    NOT NULL,
    pin_hash   TEXT    NOT NULL,
    status     TEXT    NOT NULL DEFAULT 'active'
                       CHECK(status IN ('active','revoked')),
    created_at DATETIME DEFAULT (datetime('now')),
    updated_at DATETIME DEFAULT (datetime('now'))
  )
`);

db.run(`
  CREATE TABLE IF NOT EXISTS access_logs (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id    INTEGER REFERENCES users(id) ON DELETE SET NULL,
    name       TEXT,
    status     TEXT NOT NULL CHECK(status IN ('granted','denied','revoked')),
    ip_address TEXT,
    created_at DATETIME DEFAULT (datetime('now'))
  )
`);

db.run(`
  CREATE INDEX IF NOT EXISTS idx_logs_created
  ON access_logs(created_at DESC)
`);

// ── Migration: rfid_uid (aman untuk dijalankan ulang) ─────
try {
  db.run("ALTER TABLE users ADD COLUMN rfid_uid TEXT");
} catch {}
db.run(`
  CREATE UNIQUE INDEX IF NOT EXISTS idx_users_rfid
  ON users(rfid_uid) WHERE rfid_uid IS NOT NULL
`);

console.log(`[DB] SQLite initialized at: ${DB_PATH}`);
