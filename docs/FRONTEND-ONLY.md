# Kontrak: hapus backend total, semuanya frontend (2026-11-25)

Keputusan pemilik proyek: aplikasi tidak punya backend dan tidak punya database.
Folder `backend/` dan `render.yaml` **dihapus** (riwayat git tetap menyimpannya).
Satu-satunya penyimpanan data adalah **localStorage browser** (`aether-orders`),
per perangkat. Dokumen ini kontrak yang berlaku; bagian API/backend di
`SPEC.md`, `REDESIGN.md`, dan `WHATSAPP-FLOW.md` menjadi historis.

## Keputusan teknis (final, jangan digubah lagi)

1. **Nomor order tunggal: `UK-ORD-XXXX`** (4 digit, unik di penyimpanan lokal).
   Format `ATH-YYYYMMDD-XXXX` dihapus — dulu menyebabkan order baru tidak bisa
   dilacak karena form `/orders` memvalidasi `/^UK-ORD-\d{4}$/`. Pesanan demo
   tetap **UK-ORD-8812**.
2. **Store lokal tunggal**: `src/lib/orders-store.ts` (sudah ditulis
   parent, JANGAN ditulis ulang) — satu-satunya yang menyentuh
   `localStorage['aether-orders']`. Shop dan admin sama-sama membaca store ini,
   jadi order yang dibuat customer muncul langsung di kanban admin (browser sama).
3. **Tanpa fetch API**: semua `fetch('/api/...')` dihapus. Katalog = `CATALOG_TEMPLATES`
   (statis, isi seed lama), paket = `PACKAGES` (statis), kontak WA =
   `NEXT_PUBLIC_WHATSAPP_NUMBER` (default placeholder `6281234567890`).
   `src/lib/api.ts` dihapus parent setelah semua import-nya lenyap.
4. **Admin lokal via Auth.js (amendemen 2026-12-07, lihat §Amendemen)**: login
   memakai Auth.js v5 (`next-auth@beta`, Google provider) dengan
   `session.strategy: 'jwt'`. Konfigurasi di `src/auth.ts`, route handler di
   `src/app/api/auth/[...nextauth]/route.ts`. Proxy (`src/proxy.ts`, pengganti
   `middleware.ts` di Next 16) **memverifikasi sesi**: decode cookie
   `authjs.session-token` / `__Secure-authjs.session-token` dengan
   `AUTH_SECRET` lewat `next-auth/jwt`, lalu email hasil decode dicocokkan ke
   allowlist `ADMIN_GOOGLE_EMAILS`. Tanpa cookie, cookie palsu, sesi customer,
   atau secret tidak cocok → redirect `/admin/login?from=...`; halaman
   `/admin/login` selalu lolos gate. Cookie lama `admin_session` dan password
   `admin123` sudah dihapus total.
5. **Konten poster**: editor admin menyimpan ke `order.drafts` (`engine: 'manual'`)
   lewat store. Skema konten tetap REDESIGN §4 (`brand/theme/poster/points[3]`).
   Brief asli customer disimpan di `order.brief`.
6. `next.config.ts`: rewrite `/api/*` dihapus; redirect `/katalog` → `/` dan
   header keamanan **tetap**.

## Kontrak store `src/lib/orders-store.ts`

```ts
export const ORDER_STORE_KEY, RECENT_EVENT ('craftai:recent-changed'),
  LAST_ORDER_KEY ('craftai-last-order'), LAST_ORDER_EVENT, ORDER_NUMBER_PATTERN
export interface StoredDraft extends OrderDraft { engine?: string }
export interface StoredOrder extends Order {
  brief?: OrderBriefPayload | null; logs: OrderLog[]; drafts: StoredDraft[];
}
listOrders(): StoredOrder[]
getOrderById(id): StoredOrder | null
getOrderByNumber(number): StoredOrder | null
remainingOf(order): number            // max((quota ?? 1) - drafts.length, 0)
createOrder(input): StoredOrder       // nomor UK-ORD-XXXX unik, status draft,
                                      // + slot brief pertama berisi brief customer
mutateOrder(id, fn): StoredOrder | null   // persist + event + updated_at
setStatus(id, to, note?): StoredOrder | null      // tulis order_logs; sinkron
                                                  // payment_status (paid=lunas,
                                                  // draft=belum_dibayar)
addRevisionNote(id, message): StoredOrder | null  // log '[REVISI] '
addBriefPoster(id, brief): {ok:true; order} | {ok:false; reason:'not_found'|'quota'}
savePoster(id, content, draftId?): StoredOrder | null // isi/perbarui SATU slot
                                                  // (draftId) — tidak menambah kuota
setDelivery(id, patch): StoredOrder | null   // '' menghapus URL/catatan (null)
toResponse(order, templateName?): OrderResponse   // bentuk {order,draft,drafts,logs,remaining}
ensureDemoOrder(): void               // seed UK-ORD-8812 lengkap (draft+logs)
```

Satu baris `drafts` = satu **slot poster** dalam kuota paket. Brief awal dari
checkout langsung menempati slot pertama; brief tambahan memakai `addBriefPoster`;
editor mengisi slot itu lewat `savePoster`. Menyimpan ulang konten yang sama
memperbarui slot yang dipilih, bukan membuat slot baru.

## Pembagian kerja (jangan tabrakan)

| Agent | Milik eksklusif |
|---|---|
| UI-SHOP | `src/lib/**` (kecuali orders-store.ts), `src/app/**` non-admin, `src/components/shop/**`, `next.config.ts` |
| UI-ADMIN | `src/proxy.ts`, `src/app/admin/**`, `src/components/admin/**` |
| DOCS-TEST | `README.md`, `docs/**` (kecuali FRONTEND-ONLY.md), `tests/**`, `.gitignore` |
| parent | `src/lib/orders-store.ts`, hapus `backend/` + `render.yaml` + `lib/api.ts`, commit & push, verifikasi akhir |

Aturan: **tidak ada `git commit`/`git push` dari subagent**. Agent lain boleh
membaca/mengimpor file milik agent lain, tidak boleh mengedit. `lib/api.ts`
jangan dihapus subagent — cukup buang semua import-nya.

## Verifikasi wajib sebelum selesai

- frontend: `npx tsc --noEmit` 0 error (error di folder milik agent lain
  dilaporkan apa adanya, bukan diperbaiki), `npx eslint src` 0 error pada file
  milik sendiri.
- DOCS-TEST: suite `pytest tests/test_e2e.py tests/test_features.py`
  lolos dengan server milik sendiri (backend sudah tidak ada).
- parent: build penuh + smoke Playwright + commit.

## Amendemen kontrak 2026-12-07 — login Google via Auth.js

Keputusan pemilik repo: perubahan kontrak berikut **diizinkan** dan menjadi
bagian dari kontrak ini.

1. **Route `/api/auth/*` diizinkan.** Ini route Auth.js (session, csrf,
   signin/callback/signout Google), **bukan** API bisnis. Poin 3 tetap berlaku:
   tidak ada endpoint untuk katalog, paket, pesanan, atau admin selain Auth.js.
2. **Admin wajib Google.** Password `NEXT_PUBLIC_ADMIN_PASSWORD` / `admin123`
   dan cookie `admin_session` dihapus dari kode, README, dan `.env.example`.
   `AdminLogin.tsx` kini menampilkan tombol **Masuk dengan Google**
   (`signIn('google')`); tidak ada field password.
3. **Customer Google opsional.** Header shop menampilkan `AccountMenu`
   (signIn/signOut via `next-auth/react`) yang dibungkus `SessionProvider` di
   root layout. Alur lacak pesanan lewat nomor order **tidak berubah** dan tetap
   bisa dipakai tanpa login.
4. **Gate memverifikasi sesi, bukan keberadaan cookie.** Perincian di §4 atas.
   Env `ADMIN_GOOGLE_EMAILS` (comma-separated) menentukan role `admin`;
   semua akun Google valid lainnya role `customer` dan tetap ditolak gerbang
   `/admin`.
5. **Credentials provider hanya untuk e2e**, aktif **hanya** bila env
   `AUTH_TEST_LOGIN` berisi `1` (login test `admin@test.local`).
   `tests/verify.sh` mengekspor env ini ke server uji; dev/produksi biasa tidak
   pernah menyalakannya.
6. **Env baru** (tercatat di `.env.example` dan README): `AUTH_SECRET`,
   `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`, `ADMIN_GOOGLE_EMAILS`,
   `AUTH_TEST_LOGIN`. Nama env Google memakai deteksi otomatis next-auth.
7. **Perubahan berkas**: `src/auth.ts` (baru), `src/lib/auth-session.ts` (baru),
   `src/app/api/auth/[...nextauth]/route.ts` (baru), `src/proxy.ts`,
   `src/components/admin/AdminLogin.tsx`, `src/components/admin/AdminShell.tsx`,
   `src/components/shop/Header.tsx`, `src/components/shop/AccountMenu.tsx` (baru),
   `src/components/ui/AuthProvider.tsx` (baru), `src/app/layout.tsx`,
   `src/app/admin/login/page.tsx`, `.env.example`, `README.md`,
   `docs/DEPLOY.md`, `tests/**`.
8. **Tidak disentuh**: `src/lib/orders-store.ts`, `src/lib/catalog.ts`,
   `src/lib/packages.ts`, `docs/SPEC.md`, `docs/REDESIGN.md`,
   `docs/WHATSAPP-FLOW.md`, `PLAN.md`, `index.html`.

Halaman terkait yang diuji suite: gate redirect, cookie palsu ditolak, sesi
customer ditolak, login test → kanban, dan keluar → sesi terhapus.
