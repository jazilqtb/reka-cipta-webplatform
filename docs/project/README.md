# Dokumentasi Project — Reka Cipta Platform

> **Set dokumentasi ini ditulis Oktober 2026 dan diverifikasi langsung dari kode pada commit `dee8cc0` (branch `main`).**
> Dibuat untuk dua pembaca sekaligus: **developer manusia** dan **AI agent** (Claude Code, Hermes, Cursor, dll).

---

## Apa project ini (30 detik)

**CV Reka Cipta Indonesia** — perusahaan distributor garam industri (B2B, Surabaya). Platform ini terdiri dari:

1. **Website publik** — company profile, katalog 5 produk garam, artikel, kalkulator kebutuhan garam, form RFQ (minta penawaran), form pendaftaran supplier.
2. **Panel admin / CRM internal** — 16 halaman untuk mengelola leads, perusahaan, distribusi, tugas, supplier, artikel, produk, konten situs (hero/logo/tentang-kami/mitra), template pesan, dan pengaturan AI proposal generator.

Monorepo dengan 3 unit deploy terpisah:

| Unit | Teknologi | Hosting |
|---|---|---|
| Frontend | Next.js **16.2.6** (App Router) + React 19 + TypeScript + Tailwind v4 | Vercel |
| Backend | Python FastAPI | Railway (root dir `/backend`) |
| Database + Auth + Storage | Supabase (PostgreSQL, region Singapore) | Supabase Cloud |

Live di `https://www.rekaciptaindonesia.com` (domain Vercel lama `reka-cipta-webplatform.vercel.app` sudah dihapus; apex redirect 308 ke `www` — `www` adalah host kanonik). Repo GitHub: `jazilqtb/reka-cipta-webplatform`.

---

## Daftar dokumen & urutan baca

| File | Isi | Baca kalau Anda… |
|---|---|---|
| [01-overview.md](01-overview.md) | Konteks bisnis, persona, peta fitur, konsep domain | Baru pertama kali buka repo ini |
| [02-architecture.md](02-architecture.md) | System design: alur data, rendering, auth, revalidation, aturan arsitektural | Akan mengubah struktur/routing/flow |
| [03-features.md](03-features.md) | Detail semua fitur halaman publik + panel admin | Akan menambah/mengubah fitur |
| [04-database.md](04-database.md) | Semua tabel, RLS, fungsi DB, storage bucket, workflow migrasi | Akan mengubah skema / query data |
| [05-backend-api.md](05-backend-api.md) | Struktur FastAPI, inventaris endpoint, services, kontrak TS↔Pydantic | Akan menambah/mengubah API |
| [06-seo.md](06-seo.md) | Metadata, sitemap, robots, JSON-LD, OG image, AI-SEO/GEO | Akan mengubah halaman publik / SEO |
| [07-deployment.md](07-deployment.md) | Vercel + Railway + Supabase, branch strategy, operasional | Akan deploy / troubleshooting prod |
| [08-environment.md](08-environment.md) | Semua env var frontend + backend, validasi, aturan keamanan | Setup local / config platform |
| [09-development.md](09-development.md) | Setup lokal, perintah, konvensi, resep perubahan umum, jebakan | Akan mulai ngoding |

**Urutan baca yang disarankan (developer baru):** 01 → 02 → 09 → dokumen lain sesuai kebutuhan.
**Urutan baca AI agent:** file ini → 02 (aturan arsitektural) → 09 (§ Pitfalls khusus AI agent) → dokumen topik sesuai tugas.

---

## Peta dokumentasi lain di repo (yang sudah ada sebelumnya)

| File | Status & catatan |
|---|---|
| `ARCHITECTURE.md` (root) | Referensi arsitektural historis paling lengkap. ⚠️ **Sebagian sudah outdated**: menyebut Next.js 14 (aktual 16.2.6), webhook `/api/revalidate` (sudah diganti Server Actions), dan struktur folder yang sudah berevolusi. Bagian konvensi (§5, §9) masih relevan. |
| `CLAUDE.md` (root) | Instruksi untuk AI agent. ⚠️ Beberapa perintah sudah basi: `npm run type-check` **tidak ada** di package.json (pakai `npx tsc --noEmit`), menyebut Next 14. |
| `AGENTS.md` (root) | Peringatan penting: versi Next.js ini punya breaking changes dari yang ada di training data AI — baca `node_modules/next/dist/docs/` sebelum menulis kode. |
| `DESIGN-SYSTEM.md` (root) | 1277 baris. Design tokens FROZEN + pola UI admin (§4.x) — **wajib baca sebelum kerja UI**. |
| `docs/CODEBASE_LEARNING_GUIDE.md` | Panduan belajar codebase dari nol (429 baris) — bagus untuk onboarding konsep Next.js App Router. |
| `docs/DEPLOYMENT_HOSTING_CONTEXT.md` | Konteks hosting lengkap + analisis migrasi VPS. |
| `docs/Epic_Doc1...` / `Epic_Doc2...` / `PRD_WebGaram...` | Dokumen produk (PRD, epics) — sejarah requirement. |
| `PROGRESS.md`, `LAPORAN_*.md` (root) | Log checkpoint & laporan audit (SEO, brand visibility) per ronde revisi. |
| `graphify-out/` | Knowledge graph codebase — lihat § graphify di [09-development.md](09-development.md). |
| `.agents/skills/` | Skill library AI (SEO/geo/audit) yang bisa dipakai agent saat kerja repo ini. |

**Hierarki kebenaran:** kode aktual > set dokumen `docs/project/` ini > dokumen lama di atas. Kalau kode dan dokumen mana pun berselisih, kode yang benar — lalu perbarui dokumennya.

---

## Fakta cepat (sering ditanyakan)

- **Next.js version:** 16.2.6 (bukan 14 — banyak dokumen lama salah).
- **Node:** 20 (`.nvmrc`), **Python:** 3.11+ (lokal 3.13).
- **Auth:** Supabase Auth + `@supabase/ssr`, login hanya di `/admin/login`. Dua gerbang: autentikasi (middleware + layout) dan otorisasi (allowlist tabel `admin_users`).
- **Database:** 27 tabel public, RLS aktif semua, migrasi via Supabase CLI (`npm run db:push`) — **dilarang edit schema via dashboard**.
- **AI:** Anthropic Claude dipanggil **hanya dari FastAPI** (proposal generator). Email via Resend. PDF proposal via WeasyPrint.
- **Test:** tidak ada framework test — verifikasi via `npm run lint` + `npx tsc --noEmit` + `npm run build` + uji manual di browser.
- **Bahasa UI:** Indonesia (`lang="id"`, locale `id_ID`).
- **CMS-ish:** konten situs (hero, logo, tentang-kami, mitra, artikel, produk, pengaturan) diedit lewat admin panel tanpa deploy ulang (ISR + `revalidatePath`).

---

## Protokol pemeliharaan set ini

1. Dokumen ini **hidup** — setiap perubahan arsitektural, skema, endpoint, atau env var **wajib** diikuti update file terkait di `docs/project/`.
2. Setiap klaim di sini harus bisa diverifikasi dari kode — cantumkan path file/baris bila meragukan.
3. Tanggal verifikasi dicantumkan per file. Kalau Anda (manusia/agent) menemukan ketidaksesuaian, perbaiki dokumen ini di commit yang sama dengan perubahan kodenya.
