# ── Build stage ──────────────────────────────────────────
FROM oven/bun:1-alpine AS base

WORKDIR /app

# Salin manifes
COPY package.json ./

# Salin source code
COPY src/   ./src/
COPY public/ ./public/

# Buat direktori data dengan kepemilikan yang benar (harus sebelum USER bun)
RUN mkdir -p /data && chown -R bun:bun /data

# ── Production image ─────────────────────────────────────
FROM base AS production

# Jalankan sebagai user bun (non-root) untuk keamanan
USER bun

EXPOSE 3000

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=10s --retries=3 \
  CMD bun -e "fetch('http://localhost:3000/api/status').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["bun", "run", "src/server.ts"]
