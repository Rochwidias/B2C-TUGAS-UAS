# Aether Creative — frontend

Frontend **Aether Creative**: platform pembuatan poster untuk UMKM. Customer
memilih contoh poster, mengisi brief, lalu editor manusia menyusun konten
poster di back-office. Aplikasi ini **frontend-only** — tidak ada backend,
tidak ada database, dan tidak ada API. Semua data pesanan hidup di
**localStorage** browser, per perangkat.

Kontrak yang berlaku: [`../docs/FRONTEND-ONLY.md`](../docs/FRONTEND-ONLY.md).

## Menjalankan

Satu terminal, satu proses:

```bash
cd frontend && npm install && npm run dev    # http://localhost:3000
```

Tidak ada server lain. Back-office ada di `http://localhost:3000/admin/login`
(password default `admin123`).

## Env

```bash
# frontend/.env.local
NEXT_PUBLIC_WHATSAPP_NUMBER=6281234567890   # nomor WA bisnis, tanpa '+'
NEXT_PUBLIC_ADMIN_PASSWORD=admin123         # password back-office (default admin123)
NEXT_PUBLIC_SITE_URL=http://localhost:3000  # opsional: metadata/sitemap/robots
```

Semua nilai `NEXT_PUBLIC_*` ikut bundle client. Nomor WhatsApp placeholder
**wajib diganti** di produksi. Gate admin juga tingkat demo: password
dibandingkan di browser dan cookie `admin_session` hanya dicek keberadaannya
oleh `src/proxy.ts` (Next.js 16 menggantikan `middleware.ts`).

## Struktur

| Path | Isi |
|---|---|
| `src/app/page.tsx` | Beranda: hero, alur 3 langkah, katalog, dua paket harga |
| `src/app/customizer/[templateId]` | Brief + live preview poster + kirim pesanan |
| `src/app/orders` | Lacak pesanan tanpa login (nomor `UK-ORD-XXXX`) |
| `src/app/orders/[id]` | Detail pesanan, stepper status, revisi, brief tambahan |
| `src/app/admin` | Back-office: statistik, kanban, detail order, delivery |
| `src/components/shop/` | Komponen customer (katalog, form brief, preview, WhatsApp) |
| `src/components/admin/` | Komponen back-office (kanban, editor poster, delivery) |
| `src/lib/catalog.ts` | Katalog template statis (3 poster) |
| `src/lib/packages.ts` | Paket statis: Satuan Rp50.000 / Hemat Rp100.000 |
| `src/lib/orders-store.ts` | Satu pintu `localStorage['aether-orders']` |
| `src/proxy.ts` | Gate halaman `/admin/**` (cek cookie `admin_session`) |

Aturan: komponen tidak membaca/menulis key localStorage pesanan sendiri — semua
lewat `orders-store.ts`, supaya skema, nomor order, dan event
`craftai:recent-changed` konsisten di satu tempat. Order yang dibuat customer
langsung tampil di kanban admin pada browser yang sama.

## Verifikasi

```bash
cd frontend && npx tsc --noEmit && npx eslint src && npm run build
bash tests/verify.sh      # Playwright: e2e + fitur, menyalakan server sendiri
```

Suite yang ada: `tests/test_e2e.py` (alur utama) dan `tests/test_features.py`
(persistensi, gate admin, responsif, error JS). `test_api.py` dan
`test_security.py` sudah dihapus bersama backend.

## Catatan Next.js 16

- `next.config.ts` memakai `cacheComponents`, yang melarang route segment
  config `export const runtime` dan `export const dynamic`.
- Konvensi `middleware.ts` sudah deprecated; gate admin memakai `src/proxy.ts`
  (wajib di `src/` karena App Router ada di `src/app`).
