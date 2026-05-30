# DorLock — Smart Mart Door Lock System

Sistem kunci pintu cerdas untuk Raspberry Pi dengan antarmuka keypad, status akses real-time, dan umpan balik suara. Dibangun dengan **Bun + SQLite** dan siap dijalankan di Docker.

---

## Fitur

| Fitur             | Keterangan                                         |
| ----------------- | -------------------------------------------------- |
| Keypad PIN        | Layout 12 tombol (0–9, HAPUS, MASUK)               |
| Status visual     | AKSES DIBERIKAN / DITOLAK / DICABUT dengan animasi |
| RFID card reader  | USB HID reader plug-and-play + pendaftaran UID     |
| Umpan balik suara | Web Audio API — nada berbeda per kondisi           |
| Rate limiting     | Kunci IP setelah 5 percobaan gagal                 |
| Admin panel       | Kelola pengguna, cabut akses, lihat log            |
| GPIO              | Kontrol relay pintu di Raspberry Pi (opsional)     |
| Containerization  | Docker + Docker Compose siap pakai                 |
| Database          | SQLite via `bun:sqlite` (zero dependency)          |

---

## Prasyarat

- [Docker](https://docs.docker.com/get-docker/) + Docker Compose **atau**
- [Bun](https://bun.sh) v1.x (untuk jalankan langsung)

---

## Mulai Cepat (Docker)

```bash
# 1. Salin file konfigurasi
cp .env.example .env

# 2. Edit PIN admin (WAJIB!)
nano .env

# 3. Build & jalankan
docker compose up -d

# 4. Seed data pengguna awal (opsional)
docker compose --profile seed run --rm dorlock-seed

# 5. Akses sistem
# Kiosk:       http://localhost:3000
# Admin panel: http://localhost:3000/admin
```

---

## Jalankan Langsung (Bun)

```bash
# Install Bun jika belum ada
curl -fsSL https://bun.sh/install | bash

# Seed data awal
bun run seed

# Jalankan server
bun run dev        # development (hot-reload)
bun run start      # production
```

---

## Konfigurasi (.env)

```dotenv
PORT=3000
DATABASE_PATH=/data/dorlock.db

# PIN untuk login admin panel
ADMIN_PIN=123456

# Durasi kunci terbuka setelah akses diberikan (ms)
DOOR_OPEN_MS=5000

# GPIO Raspberry Pi (aktifkan untuk kontrol relay)
GPIO_ENABLED=false
GPIO_PIN=17
```

---

## Endpoint API

### Publik

| Method | Path          | Keterangan                                                                  |
| ------ | ------------- | --------------------------------------------------------------------------- |
| `GET`  | `/`           | Halaman kiosk                                                               |
| `GET`  | `/admin`      | Panel admin                                                                 |
| `POST` | `/api/verify` | Verifikasi PIN `{ "pin": "123456" }` atau RFID `{ "rfid_uid": "AB12CD34" }` |
| `GET`  | `/api/status` | Status sistem                                                               |

### Admin (header: `X-Admin-Pin: <pin>`)

| Method   | Path                           | Keterangan                          |
| -------- | ------------------------------ | ----------------------------------- |
| `GET`    | `/api/admin/users`             | Daftar pengguna                     |
| `POST`   | `/api/admin/users`             | Tambah pengguna `{ "name", "pin" }` |
| `PATCH`  | `/api/admin/users/:id/revoke`  | Cabut akses                         |
| `PATCH`  | `/api/admin/users/:id/restore` | Pulihkan akses                      |
| `PUT`    | `/api/admin/users/:id/rfid`    | Daftarkan/ubah UID RFID             |
| `DELETE` | `/api/admin/users/:id/rfid`    | Hapus UID RFID                      |
| `DELETE` | `/api/admin/users/:id`         | Hapus pengguna                      |
| `GET`    | `/api/admin/logs`              | Log akses                           |

---

## Respon Verifikasi

Endpoint `/api/verify` menerima kedua format berikut:

- PIN: `{ "pin": "123456" }`
- RFID: `{ "rfid_uid": "AB12CD34" }`

Respon JSON yang sama digunakan untuk kedua metode.

---

## Respon PIN Verify

```json
// Akses diberikan
{ "status": "granted", "message": "Selamat datang, John!", "duration": 5000 }

// PIN salah
{ "status": "denied", "message": "PIN tidak valid", "attemptsLeft": 3 }

// Akses dicabut
{ "status": "revoked", "message": "Akses dicabut: Jane" }

// Terkunci (terlalu banyak percobaan)
{ "status": "locked", "message": "Coba lagi dalam 300s", "remaining": 300 }
```

---

## Kiosk Mode Raspberry Pi

Untuk tampilan kiosk penuh layar:

```bash
# Edit autostart Chromium
nano ~/.config/lxsession/LXDE-pi/autostart

# Tambahkan baris:
@chromium-browser --kiosk --noerrdialogs --disable-infobars \
  --disable-translate --no-first-run \
  http://localhost:3000
```

Atau gunakan skrip:

```bash
# /home/pi/start-dorlock.sh
#!/bin/bash
docker compose -f /home/pi/dorlock/docker-compose.yml up -d
sleep 5
chromium-browser --kiosk http://localhost:3000
```

---

## GPIO (Raspberry Pi)

Untuk kontrol relay kunci pintu:

1. Edit `.env`:

   ```dotenv
   GPIO_ENABLED=true
   GPIO_PIN=17   # BCM pin number
   ```

2. Edit `docker-compose.yml`, aktifkan:

   ```yaml
   privileged: true
   devices:
     - /dev/gpiomem:/dev/gpiomem
   ```

3. Restart container:
   ```bash
   docker compose restart dorlock
   ```

Diagram koneksi relay:

```
Raspberry Pi GPIO17 ──► Relay IN
Raspberry Pi 5V     ──► Relay VCC
Raspberry Pi GND    ──► Relay GND
Relay NO            ──► Door Lock +
Relay COM           ──► Power Supply +
```

---

## Struktur Proyek

```
dorlock/
├── src/
│   ├── server.ts        # Bun HTTP server + semua route API
│   ├── db.ts            # Inisialisasi SQLite
│   └── seed.ts          # Data awal
├── public/
│   ├── index.html       # Tampilan kiosk
│   ├── admin.html       # Panel admin
│   ├── app.js           # Logika kiosk
│   ├── admin.js         # Logika admin
│   └── sounds.js        # Web Audio API engine
├── data/                # SQLite database (volume Docker)
├── Dockerfile
├── docker-compose.yml
├── .env.example
└── package.json
```

---

## Keamanan

- PIN disimpan sebagai hash bcrypt (`Bun.password.hash`)
- Rate limiting: kunci IP setelah 5 percobaan gagal selama 5 menit
- Validasi input server-side (format PIN, panjang nama)
- Header keamanan: `X-Content-Type-Options`, `X-Frame-Options`
- Pencegahan path traversal pada static file serving
- Server berjalan sebagai user non-root di container

> **Peringatan:** Ganti `ADMIN_PIN` default sebelum deployment!
