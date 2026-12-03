# 03 — Features: Detail Fungsional per Permukaan

> Diverifikasi dari kode, Oktober 2026. Peta ringkas ada di [01-overview.md](01-overview.md); file ini masuk ke detail perilaku.

## A. Sisi Publik

### A1. Beranda `/`

- **Hero**: carousel (`HeroCarousel.tsx`, 4 foto `public/images/hero/`), overlay gelap terukur (opasitas 0,60 — hasil pengukuran kontras AA), judul & CTA dari `hero_content` (DB, editable admin), badge wordmark brand.
- **Stats**: `getHeroStats()` → RPC `get_public_hero_stats()` (jumlah produk aktif, deal, kota terlayani, total kg terkirim dari `shipments`) + baseline manual yang diset admin (untuk angka yang belum terwakili data transaksional).
- **Sections**: CompanyIdentity (wordmark + deskripsi), IndustriesGrid (6 sektor dengan ikon), ProductsPreview (dari tabel `products` + fallback identik seed), CredibilitySection (SNI, legalitas), HowItWorks (alur 3 langkah), ArticlesPreview (artikel terbaru), StagedCTA.
- **StructuredData** (`components/seo/StructuredData.tsx`): JSON-LD `Organization` (+ `Distributor`) dan `ItemList` of `Product` — tanpa `Offer` karena B2B tanpa harga publik.

### A2. Produk `/produk` & `/produk/[slug]`

- 5 SKU tetap (`dynamicParams = false`); filter kategori client-side.
- Detail: hero produk, spec table (`SpecTable.tsx` dari JSONB `specifications` dengan label dari `lib/product-spec-labels.ts`), download dokumen lab (`LabDocDownload` — dari bucket `lab-docs`), grid industri, CTA ke RFQ.
- Data: Server Component + `createPublic()` → `lib/product-mapper.ts` (mapping `ProductRow` → `Product`, path → URL).
- Admin mengubah produk → `revalidateProductRoutes()` → halaman ini menyegarkan.

### A3. Artikel `/artikel` & `/artikel/[slug]`

- List: hanya published (`is_published = true` DAN `published_at <= now()`), tab kategori (`constants/articleCategories.ts`), pagination (`ArticlePagination`), kartu artikel.
- Detail: konten HTML **disanitasi** (sanitize-html, `lib/article-content.ts`), excerpt (`lib/article-excerpt.ts`), view counter via RPC `increment_article_view` (di-track `ArticleViewTracker`), artikel terkait per kategori.
- **SEO per artikel**: `meta_title` (fallback `title`), `meta_description`, `og_image_url` (fallback thumbnail), `canonical_url` (fallback susunan dari slug), `dateModified` dari `updated_at`.
- **Slug history**: slug lama tercatat di `article_slug_history` — slug artikel boleh berubah tanpa memutus tautan lama.

### A4. Tentang Kami `/tentang-kami`

- Visi-misi (`about_mission`), timeline perusahaan (`about_timeline`), tim (`about_team` — foto dari bucket `team-photos`), struktur organisasi (`OrgStructure`), CTA.
- Semua konten editable dari `/admin/tentang-kami`.

### A5. Kontak `/kontak`

- Info perusahaan dari `company_settings`; embed Google Maps (`GMapsEmbed`); form pesan (`ContactForm` — zod + react-hook-form) → `POST /contact/send` (FastAPI) → Resend email ke admin + **SubmitFeedback** inline state (5 nada kegagalan).

### A6. Kalkulator `/kalkulator`

- Estimasi kebutuhan garam per industri — murni client-side (`lib/calculator.ts`, konstanta `lib/constants/salt-calculator.ts`), tanpa request server.
- Hasil → tombol "minta penawaran" dengan prefill `?volume=` ke `/minta-penawaran`.

### A7. Minta Penawaran (RFQ) `/minta-penawaran`

- Form multi-bagian (`components/rfq/`): identitas, industri (7 pilihan), **baris volume per jenis garam** (unit `kg | ton | sak_25 | sak_50` — dikonversi backend ke `quantity_kg` kanonik), frekuensi kirim, kota, kontak.
- Prefill dari kalkulator (`?volume=` masuk ke baris item).
- Submit → `POST /rfq/submit` (FastAPI): insert `companies`/`contacts`/`rfqs`/`rfq_items` (+ legacy `rfq_leads`) → generate proposal AI → email notifikasi (admin + mitra).
- **Jalur kegagalan terlihat** (`SubmitFeedback.tsx`): `invalid` (field disebut namanya, termasuk field tanpa kontrol di layar), `server`, `blocked` (tidak pernah sampai server), `rate_limit` (tanpa tombol coba lagi), `timeout`. Kegagalan tidak pernah menghapus isian.

### A8. Jadi Supplier `/jadi-supplier`

- Form (`components/supplier/`): nama usaha, lokasi (kota/provinsi), jenis garam tersedia (multi-select), kapasitas per bulan + satuan, WA, email.
- Submit → `POST /supplier/register` → notifikasi email admin + tercatat di `supplier_registrations`.

### A9. Elemen lintas halaman

- Navbar (wordmark, scroll state), Footer (data kontak dari `company_settings`), WhatsApp buttons (`lib/wa-link.ts`), skeleton per-route, scroll reveal (`use-scroll-reveal` + class `.reveal-*`), SectionDivider, Toaster (sonner) bottom-right, OG image dinamis per route (`opengraph-image.tsx` + `lib/og-image-template.tsx`).

## B. Panel Admin

Pola umum (dari `DESIGN-SYSTEM.md` §4): `AdminShell` (sidebar gelap + header), state kosong/muat/gagal via `AdminState`, tabel padat §4.11, form §4.7, setiap aksi entitas juga ada di halaman detail (§4.16), menyembunyikan data ≠ menghapus (§4.17).

### B1. Leads & RFQ `/admin/leads`

- Splitview: daftar (filter status/industri/tanggal/pencarian + chip Arsip dengan `archived_count` dari endpoint yang sama) + panel detail (`≥lg`) / halaman detail `<lg`.
- Kanban board per status (dnd-kit) untuk memindahkan stage.
- Detail lead: info RFQ lengkap, status & aksi, catatan admin (autosave), blok Follow-up (TaskComposer dengan quick-pick Besok/3 hari/1 minggu), histori status (dari `lead_status_history`), proposal.
- **Proposal**: Quick mode / Advanced (temperature, max_tokens, instruksi kustom) → `POST /rfq/leads/{id}/generate-proposal` (Anthropic, 35s) → preview HTML → `send-proposal` (email PDF) atau unduh `proposal.pdf` (fetch blob + header Authorization).
- **Arsip**: sembunyikan (alasan opsional) → restore; **purge permanen** dua langkah — server menolak (409) jika belum diarsipkan; konfirmasi merusak = mengetik nama perusahaan. Penjaga ada di fungsi DB (`archive_rfq_lead` menandai `rfq_leads` DAN `rfqs` sekaligus; `purge_archived_rfq_lead`). Perusahaan/kontak sengaja tidak ikut terhapus.
- Template WA per status (editable di `/admin/email-templates`) → deep link wa.me.

### B2. Perusahaan `/admin/perusahaan`

- Tabel `companies` hasil CRM expand; kandidat merge otomatis (nama dinormalisasi `normalize_company_name`, domain email kerja `work_email_domain`, telepon dinormalisasi `normalize_phone_id`, threshold pg_trgm) di `company_merge_candidates`.
- Aksi: merge (bertahan vs merger + undo via `company_merges`), tolak kandidat, refresh kandidat manual.

### B3. Distribusi `/admin/distribusi`

- CRUD komitmen pasokan (`supply_commitments`: perusahaan, produk, volume, frekuensi, periode) & pengiriman (`shipments`: tanggal, kg, tujuan).
- Rekap per periode (1m/3m/12m/all) dari `lib/data/distribution.ts` — **kg = satuan kanonik**, ton hanya kolom turunan berlabel.
- Ekspor CSV/JSON dari Route Handler `/api/admin/distribusi/export` (angka di file = angka di layar, dibangun server-side).

### B4. Tugas `/admin/tugas`

- Todo lintas entitas (nullable FK ke company/rfq/supplier), status terbuka/selesai, tenggat, pembuat; dibuat juga dari panel lead.

### B5. Supplier `/admin/suppliers` + `/admin/suppliers/[id]`

- Tabel + filter status/pencarian; detail: kartu info, metadata, status panel (new/verified/active/inactive), catatan admin, tombol template WA per status.

### B6. Artikel `/admin/articles` (+ new/edit)

- List dengan **3 keadaan terbit**: draft / terjadwal (published_at masa depan) / terbit — plus view count.
- Editor: Tiptap (heading, bold/italic, link, image inline), upload thumbnail & gambar konten (multipart progress), slug otomatis + manual (`lib/slugify.ts`), field SEO (meta title/desc, OG image, canonical), meta description.
- Publish toggle / jadwal ulang (PATCH publish, timeout 25s untuk cold start).

### B7. Produk `/admin/products` + `/admin/products/[id]/edit`

- Edit field whitelisted (backend Pydantic `extra='forbid'`), editor spesifikasi JSONB terstruktur (`SpecJSONBEditor`), upload foto & dokumen lab (XHR progress; nama file `{code-slug}-{timestamp}.{ext}`; cleanup file lama best-effort), toggle aktif, urutan tampil.

### B8. Konten situs

- `/admin/hero` — konten hero (judul/subjudul/CTA) + baseline stats.
- `/admin/logo` — pilih logo dari storage per variant (dark/light); footer & navbar ikut.
- `/admin/tentang-kami` — CRUD visi, misi, timeline, anggota tim (+ foto).
- `/admin/mitra` — CRUD mitra (logo + nama + urutan).

### B9. Pengaturan

- `/admin/settings` — company settings key-value (kontak, WA, alamat, fallback stats).
- `/admin/proposal-settings` — 4 field prompt AI terstruktur + parameter model + layout PDF customizer (header/footer/logo/warna, preview blob PDF) + histori snapshot + rollback + reset default.
- `/admin/email-templates` — tab email & WA; placeholder terdokumentasi per template; reset per template.
- `/admin/log` — tabel catatan API (waktu, metode, path, status, durasi, sebab gagal, konteks non-privasi); hanya mutasi & status ≥400.

## C. Perilaku penting yang mudap rusak (regression-prone)

1. **Form RFQ**: field turunan (mis. `volume_per_month`) TIDAK boleh masuk skema zod sebagai required — pernah membuat submit diam total (PROGRESS.md CP0).
2. **Breakpoint `lg`** = `64rem` di Tailwind v4 (bukan 1024px, dan `innerWidth` memuat scrollbar) — selalu pakai `use-media-query.ts` (matchMedia + rem), jangan `window.innerWidth < N`.
3. **Redirect login**: jangan pindahkan login ke dalam `app/admin/` — infinite loop; jangan hapus pengecualian `?denied=1`.
4. **Timeouts apiFetch**: endpoint Railway cold-start butuh 25s; AI 35s — jangan setel balik ke default 10s.
5. **Arsip vs hapus**: selalu lewat fungsi DB, jangan UPDATE flag arsip manual di satu tabel saja (dua tabel harus sinkron).
