# 07 — Deployment & Operasional

> Diverifikasi dari kode & `docs/DEPLOYMENT_HOSTING_CONTEXT.md`, Oktober 2026.

## 1. Topologi

| Unit | Platform | Trigger | Catatan |
|---|---|---|---|
| Frontend Next.js | **Vercel** | push GitHub (integrasi native, bukan CI yml) | live: `https://www.rekaciptaindonesia.com` (apex 308-redirect ke `www`; domain Vercel lama sudah dihapus) |
| Backend FastAPI | **Railway** | push GitHub | **root directory wajib `/backend`**; `Procfile` + `railpack.json` |
| DB/Auth/Storage | **Supabase** (Singapore) | `npm run db:push` manual dari lokal | ref `glwdujgmeojzcdrlcbip` |
| Repo | GitHub `jazilqtb/reka-cipta-webplatform` | — | sumber auto-deploy kedua platform |

Kenapa 3 platform: Vercel = ISR/Server Components/image optimization native; Railway = proses Python long-running + apt packages sistem untuk WeasyPrint (`libcairo2`, `libpango`, dst.); Supabase = Postgres+Auth+Storage terkelola. Tidak ada GitHub Actions — semua auto-deploy bawaan integrasi GitHub.

## 2. Branch → environment

| Branch | Environment | Efek |
|---|---|---|
| `main` | Production | Vercel prod + Railway prod |
| `dev` | Staging (demo klien) | Vercel + Railway staging |
| `feature/{task-id}-{slug}` | Preview | Vercel preview per-PR/branch |

Konvensi nama branch yang dipakai repo: `feature/E1-ENG-20-navbar-desktop`, `feat/cp2-leads-splitview`, `fix/dialog-transparan-wa-modal`.

**Gotcha tercatat:** auto-deploy ≠ langsung tayang di domain utama — pernah terjadi build sukses tapi domain produksi tetap menayangkan versi lama hingga klik **"Promote to Production"** manual di Vercel. Setelah deploy, selalu buka domain dan verifikasi.

## 3. Konfigurasi Vercel (frontend)

- Tidak ada `vercel.json` — semua lewat `next.config.ts`:
  - Security headers semua route: X-Frame-Options DENY, nosniff, Referrer-Policy, XSS-Protection, Permissions-Policy, HSTS (target grade ≥ B di securityheaders.com).
  - `images.remotePatterns`: hanya `https://*.supabase.co/storage/v1/object/public/**` — sumber gambar lain harus ditambahkan manual.
  - `allowedDevOrigins` (IP LAN untuk dev).
- Sentry: `withSentryConfig` (org `reka-cipta-dev`, project `reka-cipta-web`, upload sourcemap saat CI, `widenClientFileUpload`, treeshake logger). File `instrumentation*.ts` + `sentry.{server,edge}.config.ts`.
- Env vars wajib di dashboard: lihat [08-environment.md](08-environment.md).

## 4. Konfigurasi Railway (backend)

- Root directory `/backend`; start command dari `Procfile`; system packages dari `railpack.json` (WeasyPrint).
- Wajib set di dashboard: semua env [08-environment.md](08-environment.md) §backend — terutama `ALLOWED_ORIGINS` (WAJIB diganti dari default localhost, tanpa itu CORS memblokir frontend live) dan `ENVIRONMENT=production` (menonaktifkan `/docs`).
- Health check: `GET /health`.
- Logs: stdout (format `%(asctime)s %(levelname)s %(name)s: %(message)s`), terlihat di dashboard Railway; kegagalan mutasi juga tercatat ke `/admin/log`.

## 5. Perintah verifikasi (jalankan sebelum menganggap selesai)

```bash
npm run lint            # ESLint 9 (eslint-config-next)
npx tsc --noEmit        # typecheck — package.json TIDAK punya script type-check
npm run build           # production build (harus EXIT=0)
npm run db:diff         # pastikan tidak ada drift skema
```

Backend: `cd backend && source .venv/bin/activate && uvicorn main:app --reload --port 8000`, cek `/health` + `/docs` (non-produksi).

## 6. Prosedur rilis konten vs kode

- **Konten** (produk/artikel/hero/logo/mitra/settings/artikel terjadwal): diedit di `/admin/*` → Server Action `revalidatePath` → tayang < 1 menit, **tanpa deploy**.
- **Kode/desain**: PR → merge ke `main` → auto-build Vercel+Railway → verifikasi domain (ingat §2 gotcha Promote to Production).

## 7. Rollback & skema berbahaya

- Migrasi yang mengganti kebijakan wajib punya rencana rollback tertulis di `supabase/pending-approval/` (contoh: `ROLLBACK_20260821_crm_expand.sql`, `ROLLBACK_20260822_article_scheduling.sql`, `CONTRACT_20260821_drop_rfq_leads.sql` — drop `rfq_leads` **belum dieksekusi**, menunggu keputusan).
- Rollback aplikasi: dashboard Vercel/Railway (deployments → rollback ke build sebelumnya).

## 8. Monitoring

- Sentry error tracking (frontend+backend), alert email saat error baru/spike.
- `/admin/log` untuk pertanyaan "apa yang terjadi tadi?" pada mutasi API (retensi 30 hari / 5000 baris).
- Kelemahan yang diketahui: kegagalan yang terjadi **sebelum** request meninggalkan browser tidak muncul di `/admin/log` — ditutup oleh state kegagalan inline di form (SubmitFeedback), bukan oleh log server.

## 9. Pertimbangan migrasi platform (ringkas)

Shared hosting cPanel: **tidak realistis** (butuh proses Node+Python long-running; static export mematikan ISR/Server Actions/admin dinamis). VPS: realistis (Next.js self-host tetap dukung ISR; FastAPI jalan via systemd/pm2; Supabase tidak perlu pindah) dengan biaya ops: TLS, CI/CD, preview env, auto-restart dikerjakan sendiri. Analisis lengkap + tabel trade-off: `docs/DEPLOYMENT_HOSTING_CONTEXT.md` §12.
