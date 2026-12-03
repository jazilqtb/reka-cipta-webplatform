# 04 — Database: Skema, RLS, Fungsi, Storage, Migrasi

> Diverifikasi dari `supabase/migrations/*.sql` (43 file), Oktober 2026. Supabase project ref `glwdujgmeojzcdrlcbip`, region Singapore, `project_id = reka-cipta-platform` di `supabase/config.toml`.

## 1. Prinsip dasar

- **PostgreSQL via Supabase** — RLS (Row Level Security) aktif di semua tabel public.
- **Semua perubahan skema lewat file migrasi** (`supabase/migrations/{timestamp}_{deskripsi}.sql`) yang di-commit ke Git, dijalankan dengan `npm run db:push` (Supabase CLI). **Dilarang mengubah skema via dashboard Supabase.**
- Migrasi yang menunggu keputusan ada di `supabase/pending-approval/` (kontrak & rollback CRM expand, rollback article scheduling) — **jangan dijalankan** tanpa keputusan eksplisit.
- Seed contoh: `supabase/seeds/products_seed.sql`, `articles_seed.sql` (dipakai untuk fallback & konsistensi data awal).

## 2. Inventaris tabel (27 tabel public, dikelompokkan per domain)

### Domain: Katalog & konten publik

| Tabel | Isi | Catatan kunci |
|---|---|---|
| `products` | 5 SKU garam | `slug` unik, `category` (halus/kasar/industri), `specifications` JSONB, `photo_path` & `lab_doc_path` (**path relatif bucket**, bukan URL), `is_active`, `sort_order`, `canonical_url` + `og_image_url` (migrasi SEO 20260823160000) |
| `articles` | Artikel/blog | `slug`, `category` (education/company_news), `content` HTML, `thumbnail_path`, `view_count`, `is_published`, `published_at` (nullable → penjadwalan), field SEO (`meta_title`, `meta_description`, `og_image_path`, `canonical_url`), `updated_at` auto-trigger |
| `article_slug_history` | Riwayat slug lama | menjaga tautan lama tetap beresolve |
| `company_settings` | Key-value pengaturan perusahaan | kontak, WA, alamat, fallback stats |
| `hero_content` | Konten hero beranda | editable dari `/admin/hero` |
| `about_mission`, `about_team`, `about_timeline` | Konten tentang-kami | `sort_order` di masing-masing |
| `partners` | Mitra distribusi | logo (bucket `partner-logos`), `sort_order` |

### Domain: CRM leads (dua generasi hidup berdampingan)

| Tabel | Isi | Catatan kunci |
|---|---|---|
| `rfq_leads` | **Legacy** — masih dibaca panel admin `/admin/leads` | `status` (new/contacted/sample_sent/negotiation/deal/lost), `proposal_html`, `proposal_generated(_at)`, `proposal_sent_at`, kolom arsip `archived_at`/`archived_reason` |
| `lead_status_history` | Histori perubahan status lead | diisi trigger `log_lead_status_change` |
| `companies` | Perusahaan (CRM baru) | `name_key` (nama dinormalisasi), `email_domain` — untuk deteksi duplikat/merge |
| `contacts` | Orang kontak | FK `company_id`, `email_key`, `phone_key` |
| `rfqs` | Transaksi RFQ (CRM baru) | FK `company_id`, `contact_id`, `legacy_lead_id` (→ `rfq_leads`, `ON DELETE SET NULL`), `status`, `delivery_frequency`, `delivery_city` |
| `rfq_items` | Baris item per RFQ | `product_slug`, `quantity`, `unit`, **`quantity_kg` kanonik** |
| `supply_commitments` | Kontrak pasokan | perusahaan × produk × periode × frekuensi |
| `shipments` | Realisasi pengiriman | `shipped_on`, kg, FK ke commitment/company/supplier — sumber statistik hero publik |
| `company_merge_candidates` | Kandidat merge otomatis | skor kemiripan (pg_trgm), `status` pending/… |
| `company_merges` | Riwayat merge | mendukung undo |
| `tasks` | Tugas/follow-up | FK nullable ke company/rfq/supplier, status, tenggat |

> ⚠️ `rfq_leads.status` dan `rfqs.status` **belum tersinkron otomatis** — panel admin menulis `rfq_leads`, statistik publik membaca `rfqs`. Known issue tercatat di `PROGRESS.md`.

### Domain: Supplier

| Tabel | Isi |
|---|---|
| `supplier_registrations` | Pendaftaran publik — `business_name`, kota/provinsi, `salt_types_available[]`, kapasitas + unit, WA/email, status (new/verified/active/inactive), catatan admin |

### Domain: Proposal & template

| Tabel | Isi |
|---|---|
| `proposal_settings` | Prompt AI 4 field + parameter model + layout PDF (header/footer/logo/warna) — single row |
| `proposal_settings_history` | Snapshot per perubahan (fungsi `snapshot_proposal_settings`) — untuk rollback |
| `email_templates` | Template email per `template_type` (subject, body_html, body_text) |
| `wa_templates` | Template WA per `status_key` lead |

### Domain: Operasional & keamanan

| Tabel | Isi |
|---|---|
| `admin_users` | **Allowlist admin** — user_id Supabase yang boleh masuk panel; signup publik tetap terbuka, jadi tabel ini adalah otorisasi |
| `api_request_log` | Log permintaan bermutasi/error (lihat 02 §11) — tanpa INSERT/UPDATE/DELETE policy untuk siapa pun (append-only via service role, kecuali prune) |

(`_spike_test` adalah artefak spike awal — tidak dipakai.)

## 3. RLS — pola yang dipakai

| Pola | Berlaku di | Bentuk |
|---|---|---|
| A: public read, auth write | `company_settings`, `products`, `hero_content`, `about_*`, `partners` | `FOR SELECT USING (true)` + write `is_admin()` |
| B: public insert, admin read/write | `rfq_leads` (insert anon untuk form), `supplier_registrations`, `rfqs`/`companies`/`contacts` (insert via service role backend) | `FOR INSERT WITH CHECK (true)` + lainnya admin |
| C: conditional read | `articles` | public hanya `is_published = true` (dan publish-time tercapai); admin semua |
| D: admin-scope | mayoritas tabel era CP+ (tasks, partners, log, dst.) | semua operasi `TO authenticated USING (public.is_admin())` |
| Storage | bucket | policy upload/read/delete per bucket, umumnya admin-only write |

Fungsi kunci RLS: `public.is_admin()` (cek `auth.users` ∩ `admin_users`), `is_admin_or_service()` (mengakomodasi koneksi service-role FastAPI), `is_authenticated()`.

**Penting:** FastAPI memakai service-role key yang **bypass RLS** — karena itu `require_admin` (validasi JWT di dependency) adalah gerbang data untuk semua endpoint admin backend.

## 4. Fungsi & trigger database

| Fungsi | Tugas |
|---|---|
| `get_public_hero_stats()` | Statistik hero publik (produk aktif, deal, kota, kg terkirim, baris shipment) — dipanggil dari Next.js via RPC anon |
| `increment_article_view()` | Tambah view count artikel (dipanggil client) |
| `archive_rfq_lead(id, reason)` / `restore_rfq_lead(id)` | Tandai/hapus tanda arsip di `rfq_leads` **dan** `rfqs` sekaligus |
| `purge_archived_rfq_lead(id)` | Hapus permanen — menolak lead yang belum diarsipkan |
| `log_lead_status_change()` (trigger) | Catat histori status otomatis |
| `merge_companies(...)`, `undo_company_merge(...)`, `refresh_company_merge_candidates()` | Operasi merge perusahaan + kandidat |
| `normalize_company_name()`, `normalize_phone_id()`, `work_email_domain()` | Normalisasi untuk deteksi duplikat |
| `snapshot_proposal_settings()` (trigger) | Snapshot otomatis tiap perubahan proposal settings |
| `prune_api_request_log()` + trigger probabilistik (2%) | Retensi log 30 hari / 5000 baris tanpa cron |
| `handle_updated_at()` (trigger) | Auto-update `updated_at` |

## 5. Supabase Storage — bucket

| Bucket | Akses | Isi |
|---|---|---|
| `product-photos` | public read, admin write | foto produk |
| `lab-docs` | public read, admin write | dokumen lab per produk |
| `article-thumbnails` | public read, admin write | thumbnail artikel |
| `team-photos` | public read, admin write | foto tim tentang-kami |
| `partner-logos` | public read, admin write | logo mitra |
| `legal-docs` | **private** — signed URL 1 jam via `/api/legal-docs/[filename]` (whitelist: akta-notaris, nib, npwp, kemenkumham) | dokumen legal perusahaan |

URL pattern: `https://<project-ref>.supabase.co/storage/v1/object/public/<bucket>/<path>` — dibangun di application layer (`lib/storage.ts`, `backend/core/storage.py`); DB hanya menyimpan path relatif.

## 6. Workflow migrasi

```bash
npx supabase migration new <nama>   # buat file baru (timestamp otomatis)
npm run db:diff                     # diff lokal vs cloud
npm run db:push                     # apply ke project cloud yang ter-link
npm run db:reset                    # reset local (hati-hati)
```

Aturan:

1. Satu migrasi = satu maksud; beri nama deskriptif; ADDITIVE lebih disukai (kolom nullable + fallback di application layer — pola field SEO artikel).
2. Perubahan yang mengganti kebijakan (bukan menambah) wajib disertai rencana rollback tertulis (contoh: `pending-approval/ROLLBACK_20260822_article_scheduling.sql`).
3. Setelah `db:push`, jalankan `npm run db:diff` untuk memastikan tidak ada drift.
4. Skema baru → update file ini + `types/api.ts` (jika terlihat API) di commit yang sama.

## 7. Koneksi & kredensial

- Env koneksi DB untuk CLI: `SUPABASE_DB_PASSWORD` / `SUPABASE_DB_URL` (lihat `.env.local.example`).
- Runtime aplikasi TIDAK pakai connection string — lewat API Supabase (anon/service key).
- `supabase/.temp/linked-project.json` menyimpan hasil `supabase link` (jangan commit — sudah di .gitignore area).
