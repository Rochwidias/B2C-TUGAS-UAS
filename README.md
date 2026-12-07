# Aether Creative

B2C **platform pembuatan poster** untuk UMKM — tugas UAS. Aplikasi ini
**frontend-only**: tidak ada backend, tidak ada database, tidak ada AI, dan tidak
ada route API bisnis. Satu-satunya route `/api` adalah **`/api/auth/*` (Auth.js v5)**
untuk login Google — izin perubahan kontrak tertulis di
[`docs/FRONTEND-ONLY.md`](docs/FRONTEND-ONLY.md) (catatan 2026-12-07). Seluruh data
(katalog, paket, pesanan, brief, log) hidup di **localStorage browser**, per
perangkat. Konten poster disusun **editor manusia lewat back-office**.

Alur: customer memilih contoh poster → mengisi brief + kontak → pesanan tercatat
di browser → editor menyusun konten poster di back-office → konfirmasi, revisi,
dan serah terima berjalan lewat **WhatsApp (`wa.me`)**.

Stack: **Next.js 16 App Router, React 19, TypeScript, Tailwind v4**.

> **Kontrak yang berlaku: [`docs/FRONTEND-ONLY.md`](docs/FRONTEND-ONLY.md)**
> (2026-11-25, dengan **amendemen 2026-12-07**: login Google via Auth.js,
> route `/api/auth/*` diizinkan). Dokumen `docs/SPEC.md`, `docs/REDESIGN.md`, dan
> `docs/WHATSAPP-FLOW.md` bersifat **historis** — bagian yang menyebut API,
> backend, atau database sudah tidak berlaku, dan path `frontend/...` di
> dalamnya mengacu ke struktur lama (aplikasi sekarang di root repo).
> Folder `backend/` dan `render.yaml` sudah dihapus total.

## Harga

Harga, estimasi, dan garansi adalah **data statis** di
[`src/lib/packages.ts`](src/lib/packages.ts) — ditampilkan sebelum customer
mengirim pesanan:

| Paket | Harga | Cakupan | Estimasi | Garansi |
|---|---|---|---|---|
| **Satuan** | Rp50.000 | 1 poster | 2–4 jam kerja | Revisi 2× dalam 3 hari |
| **Paket Hemat** | Rp100.000 | 3 poster + review editor | 1–3 hari kerja | Revisi 3× dalam 7 hari |

## Target

Mahasiswa & pelajar Yogyakarta yang punya tugas dan usaha sampingan; segmen
tambahan kreator/portofolio digital dan toko online. Aktif di Instagram, TikTok,
dan WhatsApp, ingin tampil profesional di bidang desain.

## Menjalankan — satu terminal

```bash
npm install
cp .env.example .env.local   # isi AUTH_SECRET + env Google bila ingin login Google
npm run dev                  # http://localhost:3000
```

Tidak ada proses lain yang perlu dinyalakan. Semua halaman (customer dan
back-office) dilayani Next.js ini; datanya ada di browser masing-masing.

Back-office: `http://localhost:3000/admin/login` — masuk lewat **akun Google**
(wajib mengisi `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET` dan
`ADMIN_GOOGLE_EMAILS`).

## Env

| Variabel | Wajib? | Default | Fungsi |
|---|---|---|---|
| `NEXT_PUBLIC_WHATSAPP_NUMBER` | disarankan | `6281234567890` (placeholder) | Nomor bisnis untuk semua tautan `wa.me`. **Ganti di produksi.** |
| `NEXT_PUBLIC_SITE_URL` | opsional | `http://localhost:3000` | Base URL metadata, sitemap, robots. |
| `AUTH_SECRET` | wajib (produksi) | fallback non-produksi | Rahasia tanda tangan JWT sesi Auth.js. Produksi tanpa env ini → semua sesi ditolak. |
| `AUTH_GOOGLE_ID` | wajib untuk login Google | — | OAuth client Google (nama env otomatis next-auth). |
| `AUTH_GOOGLE_SECRET` | wajib untuk login Google | — | rahasia OAuth client Google. |
| `ADMIN_GOOGLE_EMAILS` | wajib untuk admin | — | Allowlist email admin (comma-separated). Di luar daftar = role `customer`. |
| `AUTH_URL` | wajib saat self-host di belakang proxy | — | Origin publik (mis. `https://aether.rochwidias.my.id`); tanpa ini URL callback Auth.js memakai host internal. |
| `AUTH_TEST_LOGIN` | hanya suite/dev terkendali | — | Menyalakan Credentials provider (login test `admin@test.local`) untuk e2e. **Jangan diisi di produksi.** |

Nama env Google memakai deteksi otomatis next-auth (`AUTH_GOOGLE_ID` /
`AUTH_GOOGLE_SECRET`); redirect URI OAuth: `<origin>/api/auth/callback/google`.

Semua variabel `NEXT_PUBLIC_*` **ikut bundle client** — rahasia Auth.js tidak
termasuk di situ. Gate admin memverifikasi sesi: [`src/proxy.ts`](src/proxy.ts)
mendecode cookie JWT `authjs.session-token` (atau `__Secure-authjs.session-token`
di https) dengan `AUTH_SECRET` lalu mencocokkan email hasil decode ke
`ADMIN_GOOGLE_EMAILS`. Cookie palsu, sesi customer, dan cookie lama
`admin_session` semuanya ditolak. Ini gate demo — sesi ada di cookie browser;
jangan simpan data sensitif di aplikasi ini.

## Akun demo

- **Pesanan demo**: nomor **UK-ORD-8812** — di-seed otomatis saat `/admin`
  dibuka atau saat nomor demo dicari di `/orders`, selama store lokal masih
  kosong. Bisa langsung buka `/orders?number=UK-ORD-8812`.
- **Back-office**: `/admin/login` → tombol **Masuk dengan Google**. Email di
  `ADMIN_GOOGLE_EMAILS` memperoleh role admin; akun Google lain tetap bisa masuk
  sebagai customer tapi `/admin` tetap tertutup. Setelah login, kanban menampilkan
  pesanan (termasuk demo) dan status bisa dipindah antar kolom.
- **Login test e2e**: bila server dijalankan dengan `AUTH_TEST_LOGIN` berisi `1`
  (suite `tests/verify.sh` mengekspornya sendiri), `/admin/login` juga menampilkan
  tombol login test `admin@test.local` — hanya untuk uji otomatis, tidak pernah
  untuk dev/produksi biasa.

## Data & store

`src/lib/orders-store.ts` adalah **satu-satunya** modul yang menulis
`localStorage['aether-orders']`. Shop dan admin sama-sama membacanya; order yang
dibuat customer langsung tampil di kanban pada browser yang sama. Komponen
dilarang menulis key localStorage pesanan sendiri.

Aturan skema singkat:

- Satu baris `drafts` = satu slot poster dalam kuota paket.
- `createOrder()` menyimpan brief awal sebagai slot pertama (belum berisi
  konten); `addBriefPoster()` menambah slot brief; `savePoster(id, content,
  draftId)` mengisi/memperbarui slot itu **di tempat** — menyimpan ulang tidak
  menambah slot/kuota.
- `setStatus()` juga menyelaraskan status pembayaran: masuk `paid` = `lunas`,
  kembali ke `draft` = `belum_dibayar`.
- `setDelivery()` menerima URL kosong untuk menghapus tautan.

Katalog ([`src/lib/catalog.ts`](src/lib/catalog.ts), 3 template) dan paket
([`src/lib/packages.ts`](src/lib/packages.ts), 2 paket) statis — tidak ada fetch.

## Halaman

| Rute | Isi |
|---|---|
| `/` | Beranda: hero, alur 3 langkah, katalog, harga & garansi |
| `/customizer/[templateId]` | Form brief + pratinjau poster + checkout WhatsApp |
| `/orders`, `/orders/[id]` | Lacak pesanan tanpa login, stepper status, revisi |
| `/admin` | Kanban + statistik (dibalik `src/proxy.ts`) |
| `/admin/login` | Form masuk back-office |
| `/admin/orders/[id]` | Brief, editor poster, status, delivery, log |
| `/manifest.webmanifest`, `/robots.txt`, `/sitemap.xml` | Metadata |

## Struktur

```
src/app/          halaman (server shell + metadata)
src/components/   shop (customer), admin (back-office), ui (toast/empty/skeleton)
src/lib/          catalog.ts, packages.ts, orders-store.ts (satu pintu localStorage)
src/auth.ts       konfigurasi Auth.js v5 (Google, session JWT, role)
src/lib/auth-session.ts  helper bersama auth + proxy (cookie, allowlist, secret)
src/app/api/auth/ route handler Auth.js (satu-satunya route /api)
src/proxy.ts      gate /admin/** (Next 16 menggantikan middleware.ts)
tests/            test_e2e.py, test_features.py, verify.sh
public/           aset statis
docs/             FRONTEND-ONLY.md (kontrak berlaku) + dokumen historis
design-system/    token & panduan desain
PLAN.md           perencanaan awal (Milestone 1, CraftAI Studio)
index.html        prototype HTML statis (Milestone 1, arsip)
```

## Verifikasi

```bash
npx tsc --noEmit
npm run lint          # eslint src
npm run build
```

Suite UI (Playwright + pytest) menyalakan server Next sendiri (default port
3720) dan mematikannya lagi:

```bash
bash tests/verify.sh
# interpreter dengan pytest + playwright:
PW_PY=/path/ke/venv/bin/python bash tests/verify.sh
# port lain (BASE_URL ikut menyesuaikan):
PORT=3722 bash tests/verify.sh
```

`tests/verify.sh` mengekspor env Auth.js untuk server uji (`AUTH_TEST_LOGIN`,
`ADMIN_GOOGLE_EMAILS`, `AUTH_SECRET`) sebelum `next start` dinyalakan.

Suite berisi 25 kasus: alur checkout → lacak → login admin → pindah status, plus
persistensi brief, skema store, sinkronisasi pembayaran, editor poster, delivery
catatan-saja, gate admin (termasuk cookie palsu, sesi customer, keluar), 404, dan
responsif.

## Catatan Next.js 16

- `next.config.ts` **tidak** memakai `cacheComponents`/`partialPrefetching`: PPR
  memakai `setTimeout` yang tidak jalan di runtime Cloudflare Workers (request
  hang → 500/1101). Aplikasi tidak memakai `use cache`/`cacheLife`/`cacheTag`,
  jadi shell statis + render dinamis biasa sudah cukup.
- Konvensi `middleware.ts` sudah deprecated; gate admin memakai `src/proxy.ts`
  (wajib di `src/` karena App Router ada di `src/app`).

## Batas yang jujur

- Data per perangkat; browser lain tidak melihat pesanan yang sama.
- Cache browser dibersihkan = riwayat pesanan hilang.
- Gate admin memverifikasi JWT dengan benar, tetapi tetap gate demo: tidak ada
  revokasi sesi luar cookie dan Google OAuth butuh env produksi sendiri.
- Tidak ada transaksi nyata; pembayaran hanya status di aplikasi.