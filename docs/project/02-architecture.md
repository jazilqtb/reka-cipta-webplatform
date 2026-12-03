# 02 — Arsitektur & System Design

> Diverifikasi dari kode, Oktober 2026. Melengkapi (dan memperbaiki bagian basi) `ARCHITECTURE.md` di root.

## 1. Gambaran besar

```
┌─────────────────┐       ┌──────────────────┐       ┌─────────────────┐
│   Browser        │──────▶│  Next.js 16      │──────▶│  FastAPI        │
│  (pengunjung /   │       │  (Vercel)        │ HTTP  │  (Railway)      │
│   admin)         │◀──────│  App Router      │◀──────│  /api/v1/*      │
└────────┬────────┘       └────────┬─────────┘       └───────┬─────────┘
         │ 'use client'            │ direct                  │ service-role
         │ apiFetch()              │ Supabase (anon/user)    │ (bypass RLS)
         ▼                         ▼                         ▼
      ┌────────────────────────────────────────────────────────────┐
      │                    Supabase (Singapore)                     │
      │  PostgreSQL + RLS · Auth (JWT) · Storage (6 bucket) · RPC   │
      └────────────────────────────────────────────────────────────┘
              │                    │                    │
              ▼                    ▼                    ▼
        Anthropic Claude      Resend Email        WeasyPrint PDF
        (proposal AI)         (notifikasi)        (proposal.pdf)
```

Prinsip pembagian kerja:

- **Next.js Server Components** → baca data langsung dari Supabase (anon key untuk halaman publik agar tetap static/ISR; cookie client untuk admin agar RLS berlaku per user).
- **Client Components** → semua mutasi & data admin lewat FastAPI (`lib/api.ts`), karena butuh JWT di header dan/atau business logic.
- **FastAPI** → satu-satunya pemanggil Anthropic/Resend/WeasyPrint; memakai service-role key (bypass RLS) sehingga gerbang `require_admin` adalah kontrol akses data utamanya.

## 2. Struktur monorepo (lengkap)

```
/                                    ← Frontend Next.js (root)
├── app/
│   ├── layout.tsx                   ← Root: metadata global, Toaster
│   ├── (public)/                    ← Route group publik (Navbar+Footer)
│   │   ├── page.tsx, produk/, artikel/, tentang-kami/, kontak/,
│   │   ├── kalkulator/, minta-penawaran/, jadi-supplier/ (+ terima-kasih)
│   │   ├── opengraph-image.tsx      ← OG image file convention
│   │   └── loading.tsx / error.tsx per route
│   ├── (auth)/admin/login/          ← Route group TERISOLASI (tanpa Navbar/Footer/AdminShell)
│   ├── admin/                       ← Panel admin (layout = auth+allowlist gate + AdminShell)
│   │   ├── {dashboard,leads,perusahaan,distribusi,tugas,suppliers,
│   │   │    articles,products,hero,logo,tentang-kami,mitra,
│   │   │    settings,proposal-settings,email-templates,log}
│   │   └── settings/actions.ts      ← Server Action khusus settings
│   ├── api/
│   │   ├── admin/distribusi/export/route.ts   ← CSV/JSON, auth via Supabase session
│   │   └── legal-docs/[filename]/route.ts     ← signed URL whitelist 4 file legal
│   ├── actions/                     ← 12 file Server Actions (lihat §6)
│   ├── sitemap.ts, robots.ts, global-error.tsx, not-found.tsx
│   └── google6bf07ee78c5ea07f.html  ← verifikasi Google Search Console
├── components/
│   ├── ui/                          ← shadcn/ui (JANGAN edit langsung)
│   ├── brand/                       ← wrapper ber-token brand (Accordion, Logo, Dialog)
│   ├── layout/                      ← Navbar, Footer, AdminShell, AdminSidebar, AdminHeader
│   ├── sections/ blocks/ forms/     ← komponen halaman publik
│   ├── admin/                       ← diorganisasi per domain: lead/, supplier/,
│   │   ├── product/, article/, settings/, task/, log/, shared/ (AdminState, AdminPrimitives)
│   ├── rfq/ calculator/ supplier/ article/ product/ seo/ animations/ decorative/
├── lib/
│   ├── supabase/{server,client,middleware,public}.ts   ← 4 konteks client (lihat §4)
│   ├── api.ts                       ← apiFetch/apiFetchMultipart → FastAPI
│   ├── env.ts                       ← publicEnv/serverEnv (throw jika kosong)
│   ├── admin-gate.ts                ← isAllowlistedAdmin() + cache 60s
│   ├── site-url.ts                  ← SITE_URL resolution (lihat 06-seo.md)
│   ├── storage.ts                   ← getPublicStorageUrl(bucket, path)
│   ├── data/                        ← data-fetching publik (articles, hero, partners, distribution, …)
│   ├── validation/                  ← skema zod (rfq, supplier, article, product)
│   ├── constants/                   ← lead-status, salt-calculator, supplier-salt-types
│   └── (utils: wa-link, slugify, calculator, article-content, image-compress, …)
├── hooks/                           ← use-media-query, use-scroll-reveal
├── constants/                       ← navigation, adminNavigation, articleCategories, clients, company-profile, homepage-sections
├── types/api.ts                     ← 56 interface — mirror Pydantic (WAJIB sinkron)
├── backend/                         ← FastAPI (lihat 05-backend-api.md)
├── supabase/                        ← config.toml + migrations/ + seeds/ + pending-approval/
├── docs/                            ← PRD, epics, laporan, dan set ini (docs/project/)
├── .agents/skills/                  ← skill AI (SEO/geo/audit) untuk agent yang kerja di repo ini
└── graphify-out/                    ← knowledge graph codebase (AST-based)
```

## 3. Route groups & konvensi App Router

| Group | Folder | Layout | Alasan desain |
|---|---|---|---|
| `(public)` | `app/(public)/` | Navbar + main + Footer | Semua halaman publik |
| `(auth)` | `app/(auth)/admin/login/` | Isolasi total | **Kritis:** login TIDAK boleh di-wrap `app/admin/layout.tsx` (yang mengecek session) → infinite redirect loop. Ada pengecualian `?denied=1` agar user yang ditolak allowlist tetap bisa melihat pesan & logout. |
| admin | `app/admin/` | Gate (auth + allowlist) + AdminShell (Sidebar/Header) | Semua route admin |
| root | `app/` | `<html>` `<body>` metadata | Tanpa navigasi |

## 4. Empat konteks Supabase client

| Konteks | File | Kunci | Catatan |
|---|---|---|---|
| Server Component / Route Handler | `lib/supabase/server.ts` | anon + cookie user | RLS berlaku per-user; dipakai halaman admin (Server Component) |
| Client Component | `lib/supabase/client.ts` | anon (browser) | Session dari localStorage/cookie untuk JWT apiFetch |
| Middleware | `lib/supabase/middleware.ts` (`updateSession()`) | anon + cookie | Refresh token tiap request |
| **Public read (static)** | `lib/supabase/public.ts` (`createPublic()`) | anon, stateless, tanpa cookie | Halaman publik tetap bisa static/ISR — tidak ada pembacaan cookie |
| FastAPI | `backend/core/supabase.py` | **service-role** | Bypass RLS — hanya lewat `require_admin` |

## 5. Strategi rendering (nilai terverifikasi dari kode)

| Route | Mode | Nilai |
|---|---|---|
| `/` | ISR | `revalidate = 3600` |
| `/produk`, `/produk/[slug]` | ISR | 3600; `[slug]` juga `dynamicParams = false` |
| `/artikel`, `/artikel/[slug]` | ISR | 300 |
| `/tentang-kami` | ISR | 86400 |
| `/kontak`, `/minta-penawaran` | ISR | 3600 |
| `/minta-penawaran/terima-kasih` | Static | `revalidate = false` |
| `/jadi-supplier` | Static | `force-static` |
| `/admin/*` | Dynamic | `cache: 'no-store'` (fetch sisi client) |
| `/sitemap.xml` | ISR | 3600 (agar artikel terjadwal masuk tanpa deploy) |

## 6. Revalidasi konten — Server Actions, BUKAN webhook

> Dokumen lama (termasuk `ARCHITECTURE.md` §6.5) masih menyebut `POST /api/revalidate` — **route itu sudah tidak ada.** `REVALIDATION_SECRET` kini tidak punya konsumen aktif di kode (hanya didefinisikan di `lib/env.ts`).

Mekanisme aktual — setiap simpan konten admin memanggil Server Action yang melakukan `revalidatePath()`:

| File action | Fungsi | Yang di-revalidate |
|---|---|---|
| `app/actions/products.ts` | `revalidateProductRoutes(slug)` | `/`, `/produk`, `/produk/[slug]`, `/sitemap.xml` |
| `app/actions/articles.ts` | `revalidateArticleRoutes(slug?)` | route artikel terkait |
| `app/actions/leads.ts` | `revalidateLeadRoutes(id)` | route admin leads |
| `app/actions/supplier.ts` | `revalidateSupplierRoutes(id)` | route admin supplier |
| `app/admin/settings/actions.ts` | `revalidateSettings()` + simpan settings | `/kontak`, dsb. |
| `app/actions/hero.ts` / `hero-stats.ts` | simpan hero + baseline stats | `/` |
| `app/actions/about.ts` | saveAboutRows/Vision + delete | `/tentang-kami` |
| `app/actions/partners.ts` | savePartners/deletePartner | `/` |
| `app/actions/logo.ts` | saveLogoPath | layout global |
| `app/actions/companies.ts` | mergeCompanies/undo/reject/refreshMergeCandidates | admin perusahaan |
| `app/actions/distribution.ts` | saveCommitment/saveShipment/deleteDistributionRow | admin distribusi |
| `app/actions/tasks.ts` | createTask/setTaskStatus/deleteTask | admin tugas |

Artinya: **edit konten dari admin panel tayang dalam hitungan detik tanpa deploy ulang.** Perubahan kode/desain tetap butuh deploy.

## 7. Auth & otorisasi — dua gerbang + tiga lapis

```
Request /admin/*
  1. middleware.ts (semua request, matcher luas)
     ├─ updateSession() refresh JWT
     ├─ RULE 1: /admin/* non-login tanpa user → redirect /admin/login?redirected=true
     └─ RULE 2: /admin/login + user valid (dan BUKAN ?denied=1) → redirect /admin/dashboard
  2. app/admin/layout.tsx (Server Component)
     ├─ getUser() → autentikasi
     └─ isAllowlistedAdmin() → OTORISASI: cek tabel public.admin_users
        (cache 60 detik per instance — biaya query terukur 162ms)
        gagal → redirect /admin/login?denied=1
  3. RLS database (public.is_admin()) → lapisan DATA
     admin yang dicabut tetap melihat menu ≤60s tapi semua tabel kosong
  4. FastAPI require_admin (dependencies/auth.py) → gerbang DATA untuk
     service-role path (bypass RLS) — verifikasi JWT Supabase
```

Keputusan desain penting:

- **Signup publik Supabase aktif** → "punya akun" ≠ "admin". Karena itu allowlist `admin_users` wajib.
- Cache allowlist hanya di lapisan render (Next.js), **tidak** di FastAPI — di backend `require_admin` adalah gerbang data satu-satunya; caching di sana berarti admin yang dicabut masih bisa menulis selama TTL.
- Login dari browser langsung ke Supabase (`signInWithPassword` di `app/(auth)/admin/login/page.tsx`) — endpoint auth FastAPI tidak dipakai frontend.

## 8. Pola fetching data — 4 jalur

1. **Server Component + `createPublic()` (anon)** — halaman publik. RLS policy public-read menjaga. Contoh: `app/(public)/page.tsx`.
2. **Server Component + `createClient()` (cookie)** — halaman admin yang di-render server. RLS `is_admin()` berlaku. Contoh: list produk di admin.
3. **Client Component + `apiFetch()`** — semua mutasi & data yang butuh business logic. JWT disisipkan otomatis (`auth: true`). **Hanya valid dari Client Component** (butuh browser session).
4. **Server Action** — tulis dari form admin + revalidatePath (lihat §6).

Kontrak penting `lib/api.ts`:
- `ApiFetchError` membawa `status` — caller membedakan 401/422/429 lewat status, bukan teks pesan.
- Timeout default 10s; endpoint cold-start Railway (publish/hapus artikel, arsip lead) 25s; endpoint AI (generate/send proposal) 35s.
- `status 0` / pesan `NETWORK_OR_CORS` = request tidak pernah sampai ke server (server mati / DNS / CORS) — browser sengaja tidak membedakan.
- 204 No Content ditangani (tidak di-`res.json()`).
- `apiFetchMultipart()` — XHR untuk upload dengan progress bar (foto produk, lab doc, thumbnail, gambar inline artikel).

## 9. Aturan arsitektural TIDAK BOLEH dilanggar

1. **File FROZEN**: `tailwind.config.ts` + `app/globals.css` — sumber design token (pengecualian tercatat di ARCHITECTURE.md §11.1). Token baru = diskusi tim dulu.
2. `components/ui/` (shadcn) jangan diedit langsung — extend lewat `components/brand/`.
3. Semua perubahan skema DB lewat file migrasi (`supabase/migrations/`) — tidak pernah via dashboard.
4. `SUPABASE_SERVICE_KEY` tidak pernah boleh berprefix `NEXT_PUBLIC_`.
5. Setiap perubahan Pydantic schema **wajib** dicerminkan ke `types/api.ts` (dan sebaliknya).
6. Path file di kolom DB storage = **path relatif bucket** (`pro-yd.jpg`), bukan URL absolut. URL dibangun di application layer (`lib/storage.ts` / `backend/core/storage.py`) supaya pindah project Supabase tidak butuh migrasi data.
7. `apiFetch` hanya dari Client Component; Server Component pakai Supabase langsung.
8. Halaman admin yang menampilkan data = boleh Server Component (RLS), yang **mengubah** data = Client Component via FastAPI.

## 10. Quirks & utang teknis yang diketahui (jujur, dari kode)

- **Router auth FastAPI double-prefix**: `routers/auth.py` punya `prefix="/api/v1/auth"` DAN di-include dengan `prefix="/api/v1"` (`main.py:109`) → path aktual `/api/v1/api/v1/auth/...`. Frontend tidak memanggilnya (login via Supabase langsung), jadi tidak menimbulkan bug — tapi jangan meniru polanya.
- `types/index.ts` kosong (0 baris) — barrel export yang direncanakan tidak pernah diisi.
- `CLAUDE.md` menyebut Next 14 dan `npm run type-check` — keduanya tidak akurat (aktual: Next 16.2.6; type-check tidak ada di scripts, pakai `npx tsc --noEmit`).
- Status lead `rfq_leads` vs `rfqs` belum tersinkron otomatis (statistik "deal" hero bisa berselisih dengan panel admin) — dicatat sebagai ACTION REQUIRED di `PROGRESS.md`.
- `REVALIDATION_SECRET` tidak lagi punya konsumen aktif (lihat §6).
- Migrasi CRM besar (`20260821110000_crm_expand.sql`) punya kontrak & rollback tertulis di `supabase/pending-approval/` — drop tabel `rfq_leads` **belum** dieksekusi; kedua skema hidup berdampingan.

## 11. Observability

- **Sentry**: frontend via `withSentryConfig` (`next.config.ts`, org `reka-cipta-dev`, project `reka-cipta-web`, upload sourcemap saat CI) + `instrumentation.ts` / `instrumentation-client.ts`; backend via `sentry-sdk` (traces 20%).
- **Logging FastAPI**: `logging.basicConfig INFO` ke stdout (Railway logs); middleware pencatatan permintaan fire-and-forget → tabel `api_request_log` (hanya mutasi & error ≥400; tanpa token/body/PII; IP dipotong /24; retensi 30 hari / 5000 baris via trigger prune probabilistik).
- **Halaman `/admin/log`** — UI membaca catatan tersebut untuk menjawab "apa yang terjadi tadi?".
