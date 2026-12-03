# 05 — Backend: FastAPI (Struktur, Endpoint, Services, Kontrak)

> Diverifikasi dari `backend/`, Oktober 2026. Deploy: Railway, root directory `/backend`, entry `main.py` via `Procfile` (`uvicorn main:app --host 0.0.0.0 --port $PORT`).

## 1. Stack & struktur folder

FastAPI 0.136.3 · Python 3.11+ · Pydantic v2 + pydantic-settings · supabase-py 2.30.1 (service role) · WeasyPrint 69 (PDF) · Anthropic SDK · Resend SDK · slowapi · sentry-sdk.

```
backend/
├── main.py                  ← app init, CORS, logging, middleware pencatatan, /health
├── core/
│   ├── config.py            ← pydantic-settings (validasi env saat startup)
│   ├── supabase.py          ← client singleton service-role
│   ├── storage.py           ← get_public_storage_url(bucket, path)
│   └── request_log.py       ← penulis log permintaan (tanpa akses objek Request)
├── dependencies/auth.py     ← require_admin() — verifikasi JWT Supabase
├── routers/                 ← 9 router (auth, settings, contact, products, rfq,
│                              proposal-settings, templates, supplier, articles)
├── schemas/                 ← mirror Pydantic dari types/api.ts
├── services/                ← business logic (lihat §4)
├── prompts/proposal_prompt.py ← prompt default proposal
├── requirements.txt · Procfile · railpack.json (apt packages utk WeasyPrint)
```

Semua router di-include dengan prefix `/api/v1` (`main.py`), kecuali `auth` yang punya prefix ganda — lihat §2 catatan.

## 2. Inventaris endpoint

> Autentikasi: `require_admin` = wajib JWT admin (Supabase) di header `Authorization`. Tanpa tanda = publik.

### `auth` (prefix router `/api/v1/auth`)

| Method | Path | Ket |
|---|---|---|
| POST | `/login`, `/logout`; GET `/me` | ⚠️ **Double-prefix quirk**: router sudah punya `prefix="/api/v1/auth"` DAN di-include dengan `prefix="/api/v1"` → path aktual `/api/v1/api/v1/auth/...`. Frontend TIDAK memakai endpoint ini (login via Supabase client langsung). Jangan jadikan referensi pola. |

### `settings` — company settings

| Method | Path | Auth | Fungsi |
|---|---|---|---|
| GET | `/api/v1/settings/` | — | Baca semua settings |
| PATCH | `/api/v1/settings/` | ✔ | Bulk update |

### `contact`

| POST `/api/v1/contact/send` | publik — form kontak → Resend email admin |

### `products`

| Method | Path | Auth | Fungsi |
|---|---|---|---|
| GET | `/api/v1/products/` | — | List produk aktif (public) |
| GET | `/api/v1/products/{slug}` | — | Detail by slug |
| GET | `/api/v1/products/admin` | ✔ | List lengkap utk admin (termasuk non-aktif) |
| PUT | `/api/v1/products/{product_id}` | ✔ | Update field whitelisted (`extra='forbid'`) |
| POST | `/api/v1/products/{product_id}/upload-photo` | ✔ | Upload foto (multipart) |
| POST | `/api/v1/products/{product_id}/upload-lab-doc` | ✔ | Upload dokumen lab |

### `rfq` — inti CRM

| Method | Path | Auth | Fungsi |
|---|---|---|---|
| POST | `/api/v1/rfq/submit` | — | Submit RFQ publik: normalisasi unit → `quantity_kg`, upsert company/contact, insert `rfqs`+`rfq_items`+legacy `rfq_leads`, generate proposal AI, kirim email |
| GET | `/api/v1/rfq/leads` | ✔ | List lead + filter (status, industry, date_from/to, search, archived) + `archived_count` |
| GET | `/api/v1/rfq/leads/{id}` | ✔ | Detail + histori status |
| PATCH | `/api/v1/rfq/leads/{id}` | ✔ | Update status/admin_notes (trigger histori) |
| DELETE | `/api/v1/rfq/leads/{id}` | ✔ | Purge permanen — 409 jika belum diarsipkan |
| POST | `/api/v1/rfq/leads/{id}/archive` · `/restore` | ✔ | Arsipkan/pulihkan (fungsi DB) |
| POST | `/api/v1/rfq/wa-template` | ✔ | Render template WA utk lead+status |
| POST | `/api/v1/rfq/leads/{id}/generate-proposal` | ✔ | AI proposal (Quick/Advanced: temperature, max_tokens, custom_instructions) |
| POST | `/api/v1/rfq/leads/{id}/send-proposal` | ✔ | Kirim proposal via email (PDF) |
| GET | `/api/v1/rfq/leads/{id}/proposal.pdf` | ✔ | Unduh PDF (WeasyPrint) |

### `proposal-settings`

| GET `""` · PUT `""` · GET `/history` · POST `/rollback/{history_id}` · POST `/reset-to-default` · POST `/layout-preview` | semua ✔ |

### `templates`

| GET/PUT `/api/v1/templates/email-templates[/{template_type}]` + POST `.../reset-to-default` | ✔ |
| GET/PUT `/api/v1/templates/wa-templates[/{status_key}]` + POST `.../reset-to-default` | ✔ |

### `supplier`

| Method | Path | Auth | Fungsi |
|---|---|---|---|
| POST | `/api/v1/supplier/register` | — | Pendaftaran publik + email notifikasi admin |
| GET | `/api/v1/supplier/` | ✔ | List + filter status/search |
| GET/PATCH | `/api/v1/supplier/{id}` | ✔ | Detail / update status & catatan |
| POST | `/api/v1/supplier/wa-template` | ✔ | Template WA per status supplier |

### `articles` (hanya operasi tulis — baca langsung Supabase)

| Method | Path | Auth | Fungsi |
|---|---|---|---|
| POST | `/api/v1/articles` | ✔ | Buat (slug auto/manual, jadwal publish) |
| PUT | `/api/v1/articles/{id}` | ✔ | Update (+ catat slug history) |
| PATCH | `/api/v1/articles/{id}/publish` | ✔ | Toggle/jadwal ulang publish |
| DELETE | `/api/v1/articles/{id}` | ✔ | Hapus (204) |
| POST | `/api/v1/articles/upload-content-image` | ✔ | Upload gambar inline editor (→ URL) |
| POST | `/api/v1/articles/{id}/upload-thumbnail` | ✔ | Upload thumbnail |

### Root

| GET `/health` | publik — `{"status":"ok","service":"reka-cipta-api","environment":...}`; Swagger `/docs` non-produksi saja |

## 3. Middleware & cross-cutting (main.py)

- **CORS**: `ALLOWED_ORIGINS` (comma-separated, di-strip — spasi setelah koma pernah bikin gagal diam-diam); di luar produksi ditambah regex origin LAN privat (RFC 1918 + localhost) untuk dev dari HP; produksi hanya daftar eksplisit.
- **Pencatatan permintaan** → `api_request_log`: fire-and-forget (diukur: versi await menambah 182–604 ms; versi task 3–8 ms). Dicatat: mutasi + respons ≥400 (GET sukses tidak); TIDAK dicatat: token, header, body, PII; IP dipotong /24; konteks opt-in via `request.state.log_context`. Ditegakkan lewat bentuk — `log_request()` tidak menerima objek `Request`.
- **Rate limit**: slowapi terpasang (handler 429); login dibatasi 5 req/IP/menit.
- **Sentry**: aktif jika `SENTRY_DSN` terisi (traces 20%).
- **Logging**: `basicConfig` INFO ke stdout — tanpa ini logger router tidak muncul di Railway.

## 4. Services

| Service | Tugas |
|---|---|
| `proposal_generator.py` | Susun prompt (dari `proposal_settings` DB + mode Advanced) → Anthropic → HTML proposal; **fallback template statis** jika AI gagal (`proposal_generated=false`) |
| `pdf_service.py` | HTML → PDF via WeasyPrint dengan layout dari settings (header/footer/logo/warna) |
| `email_service.py` | Kirim email via Resend (notifikasi RFQ, kontak, supplier, proposal + template dari DB) |
| `email_templates_service.py` / `wa_templates_service.py` | Render template dengan placeholder |
| `crm_service.py` | Logika companies/contacts/rfqs (merge, kandidat, normalisasi) |
| `storage_service.py` | Upload/hapus file bucket (nama file `{slug}-{timestamp}.{ext}`, cleanup best-effort) |
| `proposal_settings_service.py` | CRUD settings + snapshot histori + rollback |

## 5. Kontrak TypeScript ↔ Pydantic — WAJIB sinkron

- Sumber TypeScript: `types/api.ts` (56 export: interface/type).
- Aturan: setiap perubahan field di `backend/schemas/*.py` **harus** dicerminkan di `types/api.ts` pada commit yang sama (dan sebaliknya) — tidak ada generator otomatis (keputusan v1: manual sync, evaluasi openapi-typescript jika endpoint > 20).
- Enum yang juga wajib sinkron ke konstanta frontend: `salt_types_available` ↔ `lib/constants/supplier-salt-types.ts` + `lib/validation/supplier-schema.ts`; unit RFQ ↔ `lib/rfq-units.ts`; status lead ↔ `lib/constants/lead-status.ts`.
- Error contract: FastAPI `{ detail: string, code?: string }` → frontend `ApiFetchError(message, status)` — bedakan kasus lewat `err.status`, bukan teks.

## 6. Menambah endpoint baru — checklist

1. Schema Pydantic di `backend/schemas/<domain>.py` (update juga mirror TS).
2. Logic di `backend/services/` (router tetap tipis).
3. Route di `backend/routers/<domain>.py`; tambah `dependencies=[Depends(require_admin)]` untuk data admin.
4. Cek apakah perlu `set_log_context()` untuk konteks log non-privasi.
5. Frontend: fungsi wrapper di `lib/api.ts` (timeout sesuai: 10s default / 25s cold-start / 35s AI) + types di `types/api.ts`.
6. Verifikasi: `uvicorn main:app --reload` lokal → uji via `/docs` (non-produksi) → `npx tsc --noEmit` di frontend.
