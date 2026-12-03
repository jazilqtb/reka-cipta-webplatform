# 01 — Overview: Konteks Bisnis & Peta Fitur

> Diverifikasi dari kode, Oktober 2026.

## 1. Konteks bisnis

**CV Reka Cipta Indonesia** adalah distributor garam industri bersertifikat SNI, berbasis di Surabaya, Jawa Timur. Model bisnisnya **B2B quote-based**: tidak ada harga publik — calon pembeli mengajukan RFQ (Request for Quotation), lalu tim internal memprosesnya menjadi proposal.

Posisi perusahaan di rantai pasok: **menghubungkan petani garam (supplier) dengan mitra industri (buyer)**. Karena itu platform ini melayani dua arah sekaligus:

- **Inbound leads** — industri yang minta penawaran garam.
- **Inbound suppliers** — petani/koperasi yang mendaftar jadi pemasok.

Klien mengelola situs ini lewat panel admin tanpa perlu skill teknis (konten hero, artikel, produk, logo bisa diedit dari UI).

## 2. Persona pengguna

| Persona | Tujuan | Permukaan |
|---|---|---|
| Pengunjung industri (procurement) | Cek produk, spesifikasi lab, minta penawaran | `/produk`, `/produk/[slug]`, `/minta-penawaran`, `/kalkulator` |
| Calon supplier (petani/koperasi) | Daftar jadi pemasok | `/jadi-supplier` |
| Pembaca umum | Edukasi garam & berita perusahaan | `/artikel`, `/tentang-kami` |
| Admin internal (tim Reka Cipta) | Kelola seluruh bisnis: leads → proposal → deal → distribusi | `/admin/*` (16 halaman) |

## 3. Peta fitur — sisi publik

| Route | Fitur inti | Catatan teknis |
|---|---|---|
| `/` (Beranda) | Hero carousel + stats live dari DB, identitas perusahaan, grid industri, preview 5 produk, kredibilitas, alur kerja, preview artikel, CTA bertahap, **JSON-LD structured data** | ISR 3600s; data via `lib/data/*` (anon key) |
| `/produk` | Katalog 5 produk, filter kategori (halus/kasar/industri) | ISR 3600s |
| `/produk/[slug]` | Detail: spesifikasi (tabel + JSON), dokumen lab (download), SNI badge, industri terkait, CTA RFQ | ISR 3600s, `dynamicParams = false` |
| `/artikel` | Daftar artikel published, tab kategori (edukasi/berita), pagination | ISR 300s |
| `/artikel/[slug]` | Detail artikel (HTML disanitasi), view counter (RPC increment), artikel terkait, **SEO fields per artikel** (meta title, OG image, canonical), dukungan slug lama via `article_slug_history` | ISR 300s |
| `/tentang-kami` | Visi-misi, timeline, tim (foto dari storage), struktur organisasi, CTA | ISR 86400s |
| `/kontak` | Info kontak, form pesan (→ FastAPI → Resend email), embed Google Maps | ISR 3600s |
| `/kalkulator` | Kalkulator kebutuhan garam per industri — 100% client-side, hasil bisa diteruskan ke RFQ dengan prefill `?volume=` | Static |
| `/minta-penawaran` | Form RFQ multi-baris (per jenis garam + satuan kg/ton/sak), prefill dari kalkulator → **AI proposal (Anthropic) + email (Resend)** via FastAPI | ISR 3600s (form client-side) |
| `/minta-penawaran/terima-kasih`, `/jadi-supplier/terima-kasih` | Konfirmasi submit | Static |
| `/jadi-supplier` | Form pendaftaran supplier (lokasi, jenis garam, kapasitas) → FastAPI → notifikasi email admin | Static |
| Global | Navbar (wordmark brand), footer, WhatsApp deep-link (`lib/wa-link.ts`), skeleton loading, scroll-reveal animation, OG image per route | |

## 4. Peta fitur — panel admin (`/admin/*`)

Sumber kebenaran menu: `constants/adminNavigation.ts` (3 kelompok).

**Menu Utama (pekerjaan harian):**

| Halaman | Fitur |
|---|---|
| `/admin/dashboard` | Ringkasan bisnis (leads, artikel, statistik hero) |
| `/admin/leads` | CRM pipeline: splitview daftar + panel detail, Kanban drag-drop (dnd-kit), filter (status/industri/tanggal/pencarian), arsip & restore & purge (dijaga fungsi DB), tugas follow-up, catatan admin, generate proposal (AI Quick/Advanced mode), kirim proposal via email, download PDF proposal, template WA per status |
| `/admin/leads/[id]` | Detail lead penuh (semua aksi tersedia juga di layar sempit — aturan DESIGN-SYSTEM §4.16) |
| `/admin/perusahaan` | Manajemen perusahaan (CRM `companies`): merge kandidat otomatis (fuzzy name/email/phone), merge & undo, hasil merge dari `company_merge_candidates` |
| `/admin/distribusi` | Distribusi: komitmen pasokan (supply commitments), pengiriman (shipments), rekap per periode, ekspor CSV/JSON (`/api/admin/distribusi/export`) |
| `/admin/tugas` | Tugas & follow-up lintas entitas (perusahaan/RFQ/supplier), status, tenggat |
| `/admin/suppliers` (+`/[id]`) | Manajemen supplier: status (new/verified/active/inactive), catatan, template WA |
| `/admin/articles` (+`/new`, `/[id]/edit`) | Editor artikel Tiptap (rich text + upload gambar inline), thumbnail upload, **field SEO** (meta title/description, OG image, canonical), jadwal publish (published_at masa depan), 3 keadaan terbit (draft/terjadwal/terbit), slug + riwayat slug |
| `/admin/products` (+`/[id]/edit`) | Edit produk: field whitelisted (Pydantic `extra='forbid'`), upload foto + dokumen lab (progress bar XHR), editor spesifikasi JSONB |

**Konten Situs (disunting sesekali, langsung terlihat pengunjung):**

| Halaman | Fitur |
|---|---|
| `/admin/hero` | Konten hero beranda + baseline statistik |
| `/admin/logo` | Logo situs (variant gelap/terang) — dari storage, bukan file statis |
| `/admin/tentang-kami` | CMS konten tentang-kami: visi, misi, timeline, tim (CRUD + foto) |
| `/admin/mitra` | Mitra distribusi (logo + urutan) |

**Pengaturan:**

| Halaman | Fitur |
|---|---|
| `/admin/settings` | Company settings (key-value: kontak, stats fallback, dll.) |
| `/admin/proposal-settings` | Editor prompt AI (4 field terstruktur: role/task/constraints/output-format), model & parameter, **layout customizer PDF** (header/footer/logo/warna + preview), histori + rollback + reset |
| `/admin/email-templates` | Editor template email (per tipe) + template WA (per status lead), placeholder, reset ke default |
| `/admin/log` | Catatan permintaan API (tabel `api_request_log`): hanya mutasi & error ≥400, IP dipotong /24, retensi 30 hari/5000 baris |

## 5. Konsep domain inti

- **Produk** — 5 SKU garam: `garam-halus-yodium`, `garam-halus-non-yodium`, `garam-kasar-industri`, `garam-kasar-petani`, `garam-ghpt`. Kategori: `halus | kasar | industri`. Data spesifikasi JSONB + foto + dokumen lab di Supabase Storage.
- **Lead / RFQ** — entri form minta penawaran. Pipeline status: `new → contacted → sample_sent → negotiation → deal | lost` (type `LeadStatus` di `types/api.ts`). Dua generasi skema ada bersamaan: `rfq_leads` (legacy, masih dipakai panel admin) dan CRM baru `companies`+`contacts`+`rfqs`+`rfq_items` (dipakai statistik publik `get_public_hero_stats()`). ⚠️ Status kedua tabel ini **belum sinkron otomatis** — ketidaksesuaian deal count sudah dicatat sebagai known issue di `PROGRESS.md`.
- **Proposal** — dokumen penawaran: dibuat AI (Anthropic, prompt bisa diedit admin) → HTML → PDF (WeasyPrint) → dikirim via email (Resend). Fallback template statis kalau AI gagal (`proposal_generated = false`).
- **Distribusi** — `supply_commitments` (kontrak pasokan perusahaan) dan `shipments` (realisasi kirim, satuan kanonik kg). Statistik hero publik dihitung dari sini.
- **Artikel** — kategori `education | company_news`, penjadwalan publish, view count via RPC, slug history untuk redirect/SEO.
- **Tugas** — todo lintas entitas (company/rfq/supplier) dengan tenggat & quick-pick follow-up.

## 6. Integrasi pihak ketiga

| Layanan | Dipakai untuk | Dipanggil dari |
|---|---|---|
| Anthropic Claude | Generate proposal RFQ | FastAPI saja (`services/proposal_generator.py`) |
| Resend | Email notifikasi (RFQ, kontak, supplier, proposal) | FastAPI saja (`services/email_service.py`) |
| Sentry | Error tracking frontend + backend | `@sentry/nextjs` + `sentry-sdk` |
| Supabase | PostgreSQL + Auth + Storage + RPC | Semua unit |
| Google (Search Console) | Verifikasi situs (meta tag di `app/layout.tsx` + file `app/google6bf07ee78c5ea07f.html`) | — |

## 7. Yang TIDAK ada (kalau Anda mencarinya)

- Tidak ada framework test (unit/e2e) — verifikasi manual + typecheck + build.
- Tidak ada sistem pembayaran / keranjang (B2B quote-based).
- Tidak ada multi-tenant / role hierarki — hanya admin (allowlist) vs publik.
- Tidak ada dark mode aktif (variabel disiapkan, v2 admin).
- Tidak ada GitHub Actions / CI pipeline — auto-deploy via integrasi GitHub Vercel & Railway.
