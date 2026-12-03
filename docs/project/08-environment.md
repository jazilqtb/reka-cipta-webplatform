# 08 — Environment Variables

> Diverifikasi dari `lib/env.ts`, `backend/core/config.py`, `.env.local.example`, `backend/.env.example`, Oktober 2026. Perbaruan domain: 30 Nov 2026 — migrasi ke `https://www.rekaciptaindonesia.com` (domain Vercel lama dihapus).

## 1. File env di repo

| File | Unit | Di-commit? | Isi |
|---|---|---|---|
| `.env.local` | Frontend | ❌ (gitignore) | nilai lokal aktual |
| `.env.local.example` | Frontend | ✅ | template semua var frontend |
| `backend/.env` | Backend | ❌ | nilai lokal aktual |
| `backend/.env.example` | Backend | ✅ | template var backend |
| `.env.sentry-build-plugin` | Build | ✅ | token upload sourcemap Sentry (CI) |

## 2. Frontend (Next.js / Vercel)

### Public (di-inline ke browser — aman diekspos)

| Variable | Wajib | Dipakai untuk | Divalidasi di |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | ✅ | URL project Supabase (client & public client) | `lib/env.ts` — throw saat startup |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | ✅ | Anon key (RLS aktif) | `lib/env.ts` — throw |
| `NEXT_PUBLIC_API_URL` | ✅ | Base URL FastAPI (Railway) — dipakai `lib/api.ts` | `lib/env.ts` — throw |
| `NEXT_PUBLIC_SENTRY_DSN` | opsional | Sentry frontend (default `''`) | `lib/env.ts` |
| `NEXT_PUBLIC_BASE_URL` | ✅ di Vercel prod | **Canonical site URL** (SEO: metadataBase, sitemap, robots, og:url, JSON-LD). Nilai dinormalisasi (`lib/site-url.ts` memangkas spasi & trailing slash); jika kosong → default `https://www.rekaciptaindonesia.com`. Isi di Vercel production: `https://www.rekaciptaindonesia.com` (tanpa trailing slash). | `lib/site-url.ts` |

### Server-only (TIDAK PERNAH prefix `NEXT_PUBLIC_`)

| Variable | Status | Catatan |
|---|---|---|
| `SUPABASE_SERVICE_KEY` | dipakai | service-role — Route Handler `/api/legal-docs` (signed URL); dipaparkan via `serverEnv` di `lib/env.ts` (default `''`) |
| `REVALIDATION_SECRET` | **tanpa konsumen aktif** | Sisa era webhook `/api/revalidate` yang sudah dihapus; revalidasi kini via Server Actions. Disimpan untuk kompatibilitas. |
| `SUPABASE_DB_PASSWORD`, `SUPABASE_DB_URL` | lokal | koneksi `supabase` CLI (db push/diff) |

**Aturan inlining (dari komentar `lib/env.ts`):** bundler hanya meng-inline `process.env.X` yang diakses **secara statis**. `process.env[key]` dinamis = `undefined` di browser. Karena itu semua akses env frontend lewat `lib/env.ts` (`publicEnv`/`serverEnv`), dan jangan meng-import `serverEnv` di file `'use client'`.

## 3. Backend (FastAPI / Railway) — `core/config.py` (pydantic-settings, crash saat startup jika wajib kosong)

| Variable | Wajib | Default | Dipakai untuk |
|---|---|---|---|
| `SUPABASE_URL` | ✅ | — | koneksi DB service-role |
| `SUPABASE_SERVICE_KEY` | ✅ | — | service-role (bypass RLS) |
| `SUPABASE_JWT_SECRET` | ✅ | — | verifikasi JWT di `require_admin` |
| `ALLOWED_ORIGINS` | ✅ | `http://localhost:3000` | CORS, comma-separated — **wajib diganti di Railway prod**; sertakan `https://www.rekaciptaindonesia.com` (tanpa itu browser memblokir semua panggilan frontend → backend). Entri di-strip spasi |
| `ENVIRONMENT` | ✅ | `development` | `production` → matikan `/docs` + matikan regex CORS LAN |
| `FRONTEND_URL` | opsional | `https://www.rekaciptaindonesia.com` | menyusun link (mis. ke admin panel) di email |
| `RESEND_API_KEY` | untuk fitur email | `''` | Resend |
| `ANTHROPIC_API_KEY` | untuk fitur AI | `''` | proposal generator |
| `SENTRY_DSN` | opsional | `''` | Sentry backend |
| `REVALIDATION_SECRET` | opsional | `''` | kompatibilitas lintas stack (belum dipakai aktif) |

## 4. Checklist setup platform

**Vercel (Production):** 4 var public + 2 server-only (§2) + `NEXT_PUBLIC_BASE_URL=https://www.rekaciptaindonesia.com` (canonical — wajib, tanpa trailing slash; nilai lama yang menunjuk domain Vercel yang sudah dihapus HARUS diganti).

**Railway (Production):** semua §3 — jangan lupa `root directory = /backend`, `ENVIRONMENT=production`, dan `ALLOWED_ORIGINS` memuat `https://www.rekaciptaindonesia.com` (dengan `https://`, tanpa trailing slash).

**Lokal:** `cp .env.local.example .env.local` + `cp backend/.env.example backend/.env`, isi nilai dari dashboard Supabase (Settings → API) — anon key, service key, URL; JWT secret dari Supabase Auth settings.

## 5. Aturan keamanan env

1. Service key / JWT secret tidak pernah boleh berprefix `NEXT_PUBLIC_` dan tidak pernah muncul di kode client.
2. Jangan commit nilai aktual — hanya `.example`.
3. Semua akses frontend lewat `lib/env.ts`; semua akses backend lewat `core/config.py` (`settings.X`) — bukan `os.getenv` tersebar.
4. Menambah env var baru = update file ini + `.env.local.example`/`.env.example` + dashboard platform, satu commit.
