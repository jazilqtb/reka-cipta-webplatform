# 09 — Development: Setup, Perintah, Konvensi, Resep, Jebakan

> Diverifikasi Oktober 2026. Untuk AI agent: baca §7 dulu sebelum menulis satu baris kode pun.

## 1. Prasyarat

- **Node 20** (`.nvmrc`; `nvm use`)
- **Python 3.11+** (lokal dipakai 3.13)
- Supabase CLI (dev dep tersedia via npm scripts)
- Akun/akses: Supabase project, Railway, Vercel, Sentry (untuk operasional — tidak dibutuhkan untuk ngoding lokal selama env lokal terisi)

## 2. Setup lokal pertama kali

```bash
# Frontend
npm install
cp .env.local.example .env.local        # isi nilai dari dashboard Supabase

# Backend
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env                    # isi nilai

# Jalan
npm run dev                             # frontend :3000
uvicorn main:app --reload --port 8000   # backend  (dalam backend/, venv aktif)
```

Login admin lokal: perlu user di Supabase Auth **dan** baris di tabel `admin_users` (allowlist) — tanpa keduanya akan ditolak `?denied=1`.

## 3. Perintah

| Perintah | Fungsi |
|---|---|
| `npm run dev` | dev server :3000 |
| `npm run build` | production build (gate kualitas utama) |
| `npm run start` | serve hasil build |
| `npm run lint` | ESLint 9 |
| `npx tsc --noEmit` | typecheck — ⚠️ **TIDAK ada** `npm run type-check` (CLAUDE.md basi) |
| `npm run db:push` / `db:diff` / `db:reset` | Supabase CLI migrasi/diff/reset |
| `npx supabase migration new <nama>` | buat file migrasi baru |

Tidak ada framework test. Kualitas dijaga oleh: typecheck + lint + build + uji manual browser (pola verifikasi tercatat di `PROGRESS.md` — selalu uji di peramban sungguhan untuk flow form).

## 4. Konvensi kode

| Hal | Aturan |
|---|---|
| Komponen React | `PascalCase.tsx` |
| Non-komponen TS | `kebab-case.ts` |
| Hooks | `use-kebab-case.ts` |
| Konstanta | file `kebab-case.ts`, export `SCREAMING_SNAKE_CASE` |
| Python | `snake_case.py`; Pydantic `PascalCase` |
| Migrasi | `{timestamp}_{deskripsi}.sql` |
| CSS | **Tailwind utility only** — tanpa CSS Modules/styled-components; custom CSS hanya di `globals.css` (FROZEN) |
| Server vs Client | default Server Component; `'use client'` hanya bila butuh state/effect/browser API/event handler/usePathname-useRouter (decision tree: `ARCHITECTURE.md` §5) |
| Komposisi | Server wrapper fetch data → props → client leaf interaktif |
| Bahasa UI & komentar | Indonesia; istilah teknis English |

## 5. File & area yang dilindungi

| Area | Aturan |
|---|---|
| `tailwind.config.ts`, `app/globals.css` | **FROZEN** — token design system; perubahan = keputusan tim + catat pengecualian di `ARCHITECTURE.md` §11.1 |
| `components/ui/*` (shadcn) | jangan edit langsung — extend via `components/brand/` |
| `app/(auth)/admin/login/` lokasi | jangan dipindah ke `app/admin/` (infinite redirect) |
| `middleware.ts` rules + pengecualian `?denied=1` | jangan diubah tanpa memahami 02 §7 |
| Fungsi DB arsip/purge/merge | dipakai lewat endpoint, jangan ditulis ulang di JS |
| `supabase/pending-approval/*` | menunggu keputusan — jangan dijalankan |
| `.env*` aktual, `backend/.env` | jangan dibaca/commit/di-print (berisi kredensial) |

## 6. Resep perubahan umum

### Tambah field pada tabel (mis. produk)

1. Migrasi ADDITIVE: kolom nullable (`npx supabase migration new ...`).
2. `npm run db:push` → `db:diff` bersih.
3. Backend: schema Pydantic (`extra='forbid'` menjaga whitelist) + service.
4. `types/api.ts`: `ProductRow`/`Product` + mapper (`lib/product-mapper.ts`) bila melibatkan storage path.
5. Admin: form + `lib/validation/product-schema.ts`.
6. Revalidate: pastikan action terkait memanggil `revalidateProductRoutes`.
7. Verifikasi: `npx tsc --noEmit` + `npm run lint` + `npm run build` + uji di browser.

### Tambah halaman admin baru

1. `app/admin/<route>/page.tsx` (Server Component baca via `lib/supabase/server`).
2. Komponen domain di `components/admin/<domain>/`; pakai `AdminState` + pola tabel §4.11 `DESIGN-SYSTEM.md`.
3. Daftarkan di `constants/adminNavigation.ts` (ikon Phosphor duotone) + `PAGE_TITLES`.
4. Mutasi → endpoint FastAPI baru (05 §6) via `lib/api.ts`; jangan mutasi langsung dari server component.

### Tambah field form publik (RFQ/supplier/kontak)

1. Skema zod (`lib/validation/*`) — **jangan** masukkan field turunan/terhitung sebagai required (preseden CP0: submit diam total).
2. `onInvalid` handler wajib ada; kegagalan lewat `SubmitFeedback`.
3. Backend Pydantic + normalisasi (pola `quantity_kg`).
4. Mirror `types/api.ts`.

### Ubah konten situs dari admin (tanpa deploy)

Pastikan Server Action memanggil `revalidatePath` route yang terdampak — ingat beranda ikut menampilkan data produk/artikel/mitra.

## 7. Khusus AI agent (Claude Code / Hermes / Cursor)

1. **BACA `AGENTS.md`**: versi Next.js ini (16.2.6) berbeda dari training data — API/konvensi bisa sudah berubah. Sebelum menulis kode Next.js, baca guide terkait di `node_modules/next/dist/docs/`. Heed deprecation notices.
2. **Dokumen lama bisa menipu**: `CLAUDE.md` & `ARCHITECTURE.md` memuat kebenaran usang (Next 14, `npm run type-check`, webhook `/api/revalidate`, struktur folder lama). `package.json` + kode = kebenaran. Set ini (`docs/project/`) adalah snapshot terverifikasi Oktober 2026.
3. **graphify** (knowledge graph di `graphify-out/`): untuk pertanyaan codebase, jalankan dulu `graphify query "<pertanyaan>"` (dan `graphify path A B` / `graphify explain <konsep>`); pakai `graphify-out/wiki/index.md` untuk navigasi luas; `GRAPH_REPORT.md` untuk review arsitektur. **Setelah mengubah kode, jalankan `graphify update .`** (AST-only, tanpa biaya API).
4. **Skill SEO tersedia in-repo** (`.agents/skills/`): untuk tugas SEO/audit/konten, muat skill `seo-audit`/`ai-seo`/`seo-geo` dulu.
5. **Verifikasi wajib sebelum mengaku selesai**: `npx tsc --noEmit` (0 error), `npm run lint`, `npm run build` (EXIT=0), dan untuk flow pengguna — uji di peramban, bukan hanya membaca kode (pola PROGRESS.md).
6. Jangan mengubah hal di §5 tanpa instruksi eksplisit user.
7. Setelah perubahan arsitektural/skema/endpoint — perbarui `docs/project/` + `graphify update .` dalam commit yang sama.

## 8. Jebakan yang sudah menggigit (jangan ulangi)

| Jebakan | Akibat | Pencegahan |
|---|---|---|
| Field terhitung tetap required di skema zod form | Submit diam total, error tak tampak (CP0 ronde 4) | Skema = hanya input pengguna; `onInvalid` wajib |
| `window.innerWidth < 1024` vs `lg:` Tailwind v4 (=64rem, tanpa scrollbar) | Panel "hilang" di lebar tertentu | Selalu `hooks/use-media-query.ts` (matchMedia + rem) |
| Timeout apiFetch 10s ke endpoint Railway cold-start | Mutasi tampak gagal padahal berhasil di server | 25s untuk operasi tulis biasa, 35s untuk AI |
| `res.json()` pada 204 | "Gagal menghapus" padahal terhapus | Sudah ditangani `lib/api.ts` — jangan tulis fetch manual baru |
| Spasi di `ALLOWED_ORIGINS` setelah koma | CORS gagal diam-diam | Sudah di-strip; tetap tulis tanpa spasi |
| Query debug `order=id.desc()` di kolom UUID | Kesimpulan data hilang yang salah | Urutkan dengan `created_at` |
| Membandingkan warna dari estimasi, bukan sampel piksel | Keputusan kontras salah | Ukur di halaman ter-render (pola CP2) |
| Mendaftar lewat signup publik ≠ admin | Akses admin tanpa izin | Allowlist `admin_users` + RLS `is_admin()` — jangan bypass |

## 9. Commit & branch

- Branch: `main` (prod), `dev` (staging), `feature/*`/`feat/*`/`fix/*` per pekerjaan.
- Pesan commit repo berbahasa Indonesia deskriptif dengan prefix `feat(scope):`, `fix(scope):`, `docs:` (lihat `git log`).
- Jangan push langsung ke `main` untuk perubahan besar — merge via feature branch (pola yang terlihat di histori).
