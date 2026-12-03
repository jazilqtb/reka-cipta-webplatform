// lib/site-url.ts
// Satu sumber kebenaran URL situs untuk semua keperluan SEO: canonical,
// metadataBase, og:url, robots.txt (host/sitemap), sitemap.xml, dan JSON-LD.
//
// 2026-11-30 — MIGRASI DOMAIN:
// - Domain Vercel lama (reka-cipta-webplatform.vercel.app) SUDAH DIHAPUS.
//   Domain produksi resmi: https://www.rekaciptaindonesia.com (apex
//   308-redirect ke `www` di Vercel — `www` adalah host kanonik).
// - Nilai env DINORMALISASI: spasi dan trailing slash dipangkas. Trailing
//   slash pernah lolos ke produksi dan menghasilkan URL ganda-slash di
//   robots.txt/sitemap.xml live ("domain//sitemap.xml") — kelas cacat itu
//   ditutup di sini by shape, bukan by disiplin penulis env.
// - Cabang VERCEL_PROJECT_PRODUCTION_URL DIHAPUS SENGAJA: nilai otomatisnya
//   selalu domain *.vercel.app, dan setelah domain lama dihapus cabang itu
//   justru jalur drift senyap kembali ke domain mati. Domain kanonik sudah
//   final, jadi fallback hardcoded kini lebih benar daripada env otomatis.


function resolveSiteUrl(): string {
  const fromEnv = process.env.NEXT_PUBLIC_BASE_URL?.trim()
  if (fromEnv) return fromEnv.replace(/\/+$/, '')
  return 'https://www.rekaciptaindonesia.com'
}

export const SITE_URL = resolveSiteUrl()
