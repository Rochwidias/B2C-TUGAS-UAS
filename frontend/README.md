# Aether Creative (frontend)

Frontend **Aether Creative** — platform pembuatan poster untuk UMKM. Aplikasi
ini **frontend-only**: tidak ada backend, database, route `/api`, maupun AI.
Seluruh data (katalog, paket, pesanan, brief, log) hidup di **localStorage
browser**, per perangkat. Kontrak yang berlaku: [`../docs/FRONTEND-ONLY.md`](../docs/FRONTEND-ONLY.md).

Alur: customer memilih contoh poster -> mengisi brief + kontak -> pesanan
tercatat di browser -> editor manusia menyusun konten poster di back-office ->
konfirmasi, revisi, dan serah terima lewat **WhatsApp (`wa.me`)**.

Stack: Next.js 16 App Router, React 19, TypeScript, Tailwind v4.

## Menjalankan

```bash
cd frontend
npm install
cp .env.example .env.local   # opsional; default tetap jalan
npm run dev                  # http://localhost:3000
```

Tidak ada proses lain yang perlu dinyalakan.

## Env

| Variabel | Wajib? | Default | Fungsi |
|---|---|---|---|
| `NEXT_PUBLIC_WHATSAPP_NUMBER` | disarankan | `6281234567890` (placeholder) | Nomor bisnis untuk semua tautan `wa.me`. Ganti di produksi. |
| `NEXT_PUBLIC_ADMIN_PASSWORD` | disarankan | `admin123` | Password back-office `/admin/login`. |
| `NEXT_PUBLIC_SITE_URL` | opsional | `http://localhost:3000` | Base URL metadata, sitemap, robots. |

Semua variabel `NEXT_PUBLIC_*` ikut bundle client. Gate admin hanya tingkat
demo: password dibandingkan di browser dan cookie `admin_session` diperiksa
keberadaannya saja oleh `src/proxy.ts`. Jangan simpan data sensitif di sini.

## Akun demo

- Pesanan **UK-ORD-8812** di-seed otomatis saat `/admin` dibuka atau saat
  nomor demo dicari di `/orders` (store lokal masih kosong).
- Back-office: `/admin/login`, password `admin123` (atur lewat env).

## Data & store

`src/lib/orders-store.ts` adalah **satu-satunya** modul yang menulis
`localStorage['aether-orders']`. Shop dan admin sama-sama membacanya; order
yang dibuat customer langsung tampil di kanban pada browser yang sama.

Aturan skema singkat:

- Satu baris `drafts` = satu slot poster dalam kuota paket.
- `createOrder()` menyimpan brief awal sebagai slot pertama (belum berisi
  konten); `addBriefPoster()` menambah slot brief; `savePoster(id, content,
  draftId)` mengisi/memperbarui slot itu **di tempat** — menyimpan ulang tidak
  menambah slot/kuota.
- `setStatus()` juga menyelaraskan status pembayaran: masuk `paid` = `lunas`,
  kembali ke `draft` = `belum_dibayar`.
- `setDelivery()` menerima URL kosong untuk menghapus tautan.

Katalog (`src/lib/catalog.ts`, 3 template) dan paket (`src/lib/packages.ts`,
2 paket) statis — tidak ada fetch.

## Halaman

| Rute | Isi |
|---|---|
| `/` | Beranda: alur 3 langkah, katalog, harga & garansi |
| `/customizer/[templateId]` | Form brief + pratinjau poster + checkout |
| `/orders`, `/orders/[id]` | Lacak pesanan tanpa login |
| `/admin` | Kanban + statistik (dibalik `src/proxy.ts`) |
| `/admin/login` | Form masuk back-office |
| `/admin/orders/[id]` | Brief, editor poster, status, delivery, log |
| `/manifest.webmanifest`, `/robots.txt`, `/sitemap.xml` | Metadata |

## Struktur

```
src/app/          halaman (server shell + metadata)
src/components/   shop (customer), admin (back-office), ui (toast/empty/skeleton)
src/lib/          catalog.ts, packages.ts, orders-store.ts
src/proxy.ts      gate /admin/** (Next 16 menggantikan middleware.ts)
tests/            test_e2e.py, test_features.py, verify.sh
```

## Verifikasi

```bash
npx tsc --noEmit
npm run lint          # eslint src
npm run build
```

Suite UI (Playwright + pytest) menyalakan server Next sendiri:

```bash
bash tests/verify.sh
```

Interpreter default `python3` harus punya `pytest` dan `playwright`
(Chromium terpasang). Bila memakai venv lain:

```bash
PW_PY=/path/ke/venv/bin/python bash tests/verify.sh
PORT=3722 bash tests/verify.sh   # base URL ikut menyesuaikan
```

Suite berisi 20 kasus: alur checkout -> lacak -> login admin -> pindah status,
plus persistensi brief, skema store, sinkronisasi pembayaran, editor poster,
delivery catatan-saja, gate admin, 404, dan responsif.

## Batas yang jujur

- Data per perangkat; browser lain tidak melihat pesanan yang sama.
- Cache browser dibersihkan = riwayat pesanan hilang.
- Gate admin bukan keamanan produksi.
- Tidak ada transaksi nyata; pembayaran hanya status di aplikasi.
