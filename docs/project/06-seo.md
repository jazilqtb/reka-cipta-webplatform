# 06 — SEO: Metadata, Sitemap, Structured Data, OG, AI-SEO

> Diverifikasi dari kode, Oktober 2026. Laporan audit historis: `LAPORAN_AUDIT_SEO.md`, `LAPORAN_PERBAIKAN_SEO.md` (root).

## 1. Fondasi: SITE_URL & metadataBase

`lib/site-url.ts` menentukan satu sumber URL untuk semua keperluan SEO:

```
NEXT_PUBLIC_BASE_URL (jika di-set) — dinormalisasi: spasi & trailing slash dipangkas
  → default: https://www.rekaciptaindonesia.com
```

**Status (migrasi domain, Nov 2026):** domain produksi resmi = `https://www.rekaciptaindonesia.com` (apex 308-redirect ke `www` di Vercel — `www` adalah host kanonik; domain Vercel lama `reka-cipta-webplatform.vercel.app` sudah dihapus). Cabang `VERCEL_PROJECT_PRODUCTION_URL` dihapus dari resolusi: nilainya otomatis domain `*.vercel.app` yang berisiko drift senyap ke domain mati. `NEXT_PUBLIC_BASE_URL` tetap wajib di-set di Vercel production: `https://www.rekaciptaindonesia.com` (tanpa trailing slash).

## 2. Metadata per halaman

- **Root** (`app/layout.tsx`): `title.default` + template `%s — CV Reka Cipta Indonesia`, description, `metadataBase: new URL(SITE_URL)`, OpenGraph (`locale: id_ID`, `type: website`, siteName), `verification.google` (token Search Console).
- **Beranda** (`app/(public)/page.tsx`): title absolute (tanpa template), description keyword Surabaya/SNI, `alternates.canonical: SITE_URL`, OG + Twitter `summary_large_image`.
- **Halaman publik lain**: masing-masing punya `metadata` sendiri dengan canonical — pola konsisten: ambil dari data DB bila dinamis (produk/artikel), susun dari slug bila tidak.
- **Artikel**: `meta_title ?? title`, `meta_description`, `og_image_url ?? thumbnail_url`, `canonical_url ?? SITE_URL/artikel/{slug}`, `dateModified` dari `updated_at` (JSON-LD).

## 3. robots.txt & sitemap.xml (generated)

- `app/robots.ts` → allow `/`, disallow `/admin/` + `/api/`, sitemap + host reference.
- `app/sitemap.ts` → `revalidate = 3600` (bukan beku di build — artikel terjadwal masuk tanpa deploy). Isi: 8 halaman statis (prioritas 0.7–1.0) + semua produk aktif (`updated_at`, priority 0.8) + semua artikel published (priority 0.6). Gagal fetch DB → halaman dinamis dikosongkan (bukan error), dicatat `console.error`.

## 4. Open Graph images (dinamis per route)

File convention Next.js `opengraph-image.tsx` (edge-generated image response) ada di:

- `app/(public)/opengraph-image.tsx` (beranda, via `lib/og-image-template.tsx`)
- `app/(public)/produk/opengraph-image.tsx`
- `app/(public)/kontak/opengraph-image.tsx`
- `app/(public)/tentang-kami/opengraph-image.tsx`

Artikel memakai `og_image_url` dari DB (fallback thumbnail) — bukan file convention.

## 5. Structured data (JSON-LD)

`components/seo/StructuredData.tsx` — hanya di beranda (data murni dari props, tanpa fetch sendiri):

- `Organization` + `additionalType: Distributor`: nama legal, alamat (Surabaya, Jawa Timur, ID), contactPoint sales (WA), sameAs.
- `ItemList` of `Product`: 5 produk (nama, kode, URL kanonik, spesifikasi NaCl bila ada).
- **Sengaja tanpa `Offer`/harga** — B2B quote-based; mengarang skema harga = risiko rich result penalty.
- Artikel detail memancarkan JSON-LD artikel sendiri (headline, datePublished/Modified, image, author Organization).

## 6. SEO artikel spesifik

- Field per artikel (migrasi `20260815091000`): `meta_title`, `meta_description`, `og_image_path`, `canonical_url` — semua nullable dengan fallback application-layer; artikel lama tidak perlu backfill.
- `article_slug_history` — ganti slug tidak memutus URL lama.
- Penjadwalan: `published_at` masa depan = terjadwal; halaman list & sitemap hanya memunculkan yang sudah terbit.
- Draft = tidak di-index (tidak dirender publik sama sekali karena RLS conditional read).
- `view_count` via RPC `increment_article_view` (bukan update row langsung — aman dari race).

## 7. Verifikasi Google & Search Console

- Meta tag: `verification.google` di `app/layout.tsx` (token `__Oqw_lgPKu_...`).
- File verification: `app/google6bf07ee78c5ea07f.html` (commit "add google search").
- Langkah manual (di luar kode): daftarkan property di Search Console → submit `https://<domain>/sitemap.xml` → pantau indexing. Detail langkah + checklist manual ada di `docs/DEPLOYMENT_HOSTING_CONTEXT.md` §8 & §10.

## 8. AI-SEO / GEO (Generative Engine Optimization)

- Repo memuat **skill library AI** di `.agents/skills/`: `ai-seo`, `seo`, `seo-audit`, `seo-geo`, `programmatic-seo`, `marketing-psychology`, `frontend-design` — lengkap dengan references & scripts (keyword research, SERP analysis, schema templates). AI agent yang mengerjakan SEO repo ini harus memuat skill terkait dulu.
- JSON-LD Organization/Product (§5) adalah fondasi AEO/GEO — fakta perusahaan jadi mesin-terbaca untuk ChatGPT/Perplexity/Gemini.
- Prinsip yang dikodekan: jangan menambahkan klaim terstruktur yang tidak ada sumbernya (mis. harga, rating).

## 9. Checklist menambah halaman publik baru (SEO)

1. `metadata` lengkap: title (template berlaku otomatis), description unik, `alternates.canonical`.
2. Tentukan strategi render (default: `export const revalidate = <detik>`; lihat 02 §5).
3. Tambahkan ke `app/sitemap.ts` hanya **setelah** halaman benar-benar live (404 di sitemap menurunkan trust).
4. OG: `opengraph-image.tsx` baru atau field DB; pastikan `next.config.ts` `images.remotePatterns` memuat host gambar.
5. Bila konten dari DB → sertakan fallback statis identik seed (pola beranda).
6. Uji: `/sitemap.xml`, `/robots.txt`, view-source (canonical + JSON-LD), Rich Results Test.
