# Deploy Aether Creative (frontend-only)

Aplikasi ini **frontend-only** (kontrak [`FRONTEND-ONLY.md`](FRONTEND-ONLY.md)):
tidak ada backend, tidak ada database, tidak ada `render.yaml`. Seluruh source
Next.js ada di **root repo** (tidak ada lagi folder `frontend/`), jadi build
tool apa pun — Vercel, Cloudflare, Netlify — cukup menunjuk root `/`. Data
pesanan hidup di localStorage browser per-perangkat, jadi tidak ada konfigurasi
server atau disk tambahan.

```
Browser  ->  https://<proj>.vercel.app        (Next.js, root directory /)
             semua halaman + data di localStorage browser masing-masing
```

## Langkah deploy (Vercel)

1. Push repo ini ke GitHub (tanpa folder `backend/` — sudah dihapus).
2. Buka dashboard Vercel -> **Add New...** -> **Project** -> **Import** repo
   `B2C-TUGAS-UAS`.
3. **Root Directory: `/` (default)** — `package.json` ada di root, jadi
   framework preset terdeteksi otomatis **Next.js**; build command dan output
   default cukup.
4. Tambahkan **Environment Variables** (Project → Settings → Environment
   Variables, atau di langkah import):

   | Variabel | Wajib? | Nilai |
   |---|---|---|
   | `NEXT_PUBLIC_WHATSAPP_NUMBER` | **Wajib diganti** | Nomor WhatsApp bisnis Anda, format internasional **tanpa `+` dan tanpa spasi**, contoh `6281234567890`. Dipakai merakit semua link `wa.me` (Buka WhatsApp saat checkout, Chat via WhatsApp di `/orders`, Chat ke Customer di back-office). Placeholder default `6281234567890` akan mengarahkan pesanan ke nomor yang salah. |
   | `AUTH_SECRET` | **Wajib** | Rahasia tanda tangan JWT sesi Auth.js, generate `openssl rand -base64 32`. Produksi tanpa env ini menolak semua sesi. |
   | `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET` | **Wajib untuk login Google** | OAuth client Google (nama env otomatis next-auth). Redirect URI: `https://<proj>.vercel.app/api/auth/callback/google`. |
   | `ADMIN_GOOGLE_EMAILS` | **Wajib untuk admin** | Allowlist email admin, dipisah koma. Email lain = role `customer`, `/admin` tetap tertutup. |
   | `AUTH_URL` | **Wajib bila di belakang proxy/reverse-proxy** | Origin publik persis, mis. `https://aether.rochwidias.my.id`. Tanpa ini Auth.js membangun `signinUrl`/`callbackUrl` dari host internal (`https://localhost:3015`) sehingga callback OAuth salah alamat. |
   | `NEXT_PUBLIC_SITE_URL` | Opsional | URL produksi, mis. `https://<proj>.vercel.app` — dipakai metadata, `sitemap.ts`, dan `robots.ts`. Default `http://localhost:3000`. |

5. Klik **Deploy**. Tunggu build sukses; URL produksi jadi
   `https://<proj>.vercel.app`.

Tidak ada variabel lain. `BACKEND_ORIGIN`, `NEXT_PUBLIC_API_URL`, dan
`render.yaml` **sudah tidak dipakai** — backend dihapus total 2026-11-25.

## Cloudflare

Source sudah di root repo, jadi `package.json` langsung terdeteksi (tidak perlu
set Root Directory seperti saat masih ada `frontend/`). Tapi aplikasi ini
memakai SSR — `src/proxy.ts` (gate admin) dan route dinamis — sehingga perlu
adapter:

- **Workers (SSR):** dipakai sekarang — `@opennextjs/cloudflare` +
  `wrangler.jsonc` (`main: .opennext/worker.js`, flag `nodejs_compat`) sudah ada
  di repo; detail di bagian berikut.
- **Pages (static):** hanya bisa bila aplikasi diubah ke `output: 'export'`;
  mode export tidak mendukung `proxy.ts`, jadi gate admin harus diganti dulu.

Build settings: **root `/`**, build command `npm run build`.

## Cloudflare Workers (deploy otomatis dari GitHub)

Repo ini sudah membawa kontrak OpenNext: `wrangler.jsonc`, `open-next.config.ts`,
dan `scripts/ci-prepare-build.mjs`. Project Workers Builds (`b2c-tugas-uas`)
tidak mengisi *Build command* di dashboard, jadi `npm ci` menjalankan lifecycle
`prepare` yang — hanya bila `WORKERS_CI=1` — mem-build `.open-next/` sebelum
`npx wrangler deploy` berjalan. Di laptop `prepare` langsung keluar, jadi
`npm install` tetap cepat.

- Nama Worker **wajib** sama di tiga tempat: project dashboard, `name` di
  `wrangler.jsonc`, dan `services[].service` (self-reference
  `WORKER_SELF_REFERENCE`). Beda satu huruf = error 10143.
- Env Auth.js untuk Worker diisi di dashboard (Settings → Variables and
  Secrets): `AUTH_SECRET`, `AUTH_URL`, `ADMIN_GOOGLE_EMAILS`, `AUTH_GOOGLE_ID`,
  `AUTH_GOOGLE_SECRET`, `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_WHATSAPP_NUMBER`.
  `NEXT_PUBLIC_*` ter-bake saat build, jadi ubah = push ulang.
- Deploy lokal: `npm run deploy` (build OpenNext + wrangler deploy); preview:
  `npm run preview`.
- **PPR/Cache Components sengaja dimatikan** (`next.config.ts`): runtime Workers
  tidak mendukung `setTimeout` yang dipakai PPR, sehingga semua halaman berakhir
  `500 error 1101` (request hang, terbukti lewat `wrangler tail`). Tanpa PPR,
  konten dirender statis/dinamis biasa dan seluruh rute worker sehat —
  diverifikasi: `/` 200, `/admin` 307, `/admin/login` 200, `/orders?...` 200.
- `src/proxy.ts` masih *Node.js middleware* (eksperimental di OpenNext), tapi
  gate terbukti jalan di worker: sesi Auth.js diverifikasi `wrangler tail` dan
  login test → papan pesanan tampil.

## Self-host (dipakai sekarang: `aether.rochwidias.my.id`)

Deploy aktif saat ini **bukan** Vercel: aplikasi jalan sebagai service systemd
user di box ini, lalu diekspos lewat Cloudflare Tunnel.

```
Browser -> https://aether.rochwidias.my.id
        -> Cloudflare Tunnel (hermestunnel)
        -> http://127.0.0.1:3015  (next start, aether-creative.service)
```

- **Unit systemd:** [`deploy/aether-creative.service`](../deploy/aether-creative.service)
  — `WorkingDirectory` repo, `EnvironmentFile=.env.local`, `PORT=3015`.
  Port 3015 dipilih agar tidak bertabrakan dengan service lain di box
  (toko 3002, undangan 3004, chat 3010, adminer 8082).
- **Env produksi:** `.env.local` di root repo (gitignored, mode 600). Dibaca
  `next build` **dan** `next start`; `NEXT_PUBLIC_*` ter-bake saat build.
  Minimal: `AUTH_SECRET` (`openssl rand -base64 32`), `AUTH_URL`,
  `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_WHATSAPP_NUMBER`, `ADMIN_GOOGLE_EMAILS`.
- **Ingress tunnel:** `~/.cloudflared/config.yml` →
  `aether.rochwidias.my.id` → `http://127.0.0.1:3015`; CNAME dibuat dengan
  `cloudflared tunnel route dns hermestunnel aether.rochwidias.my.id`.

Alur kerja rutin:

```bash
npm run build                                  # wajib setelah ubah kode / NEXT_PUBLIC_*
systemctl --user restart aether-creative       # layani build baru
systemctl --user status aether-creative
bash tests/verify.sh                           # suite uji (server sendiri, port 3720)
```

Verifikasi cepat produksi (semua harus sesuai):

```bash
curl -s -o /dev/null -w '%{http_code}\n' https://aether.rochwidias.my.id/          # 200
curl -s -o /dev/null -w '%{http_code} %{redirect_url}\n' https://aether.rochwidias.my.id/admin
# 307 -> https://aether.rochwidias.my.id/admin/login?from=%2Fadmin
curl -s https://aether.rochwidias.my.id/sitemap.xml | head -3                      # loc = domain publik
curl -s https://aether.rochwidias.my.id/api/auth/providers | grep -o 'callbackUrl":"[^"]*'
# harus https://aether.rochwidias.my.id/api/auth/callback/... (bukan localhost)
```

**Catatan jujur soal login di host ini:** belum ada `AUTH_GOOGLE_ID` /
`AUTH_GOOGLE_SECRET` di box ini, jadi "Masuk dengan Google" belum bisa dipakai.
Untuk demo UAS, `.env.local` menyalakan `AUTH_TEST_LOGIN=1` +
`ADMIN_GOOGLE_EMAILS=admin@test.local` sehingga tombol **Login test** muncul di
`/admin/login`. Itu **sengaja terbuka untuk demo** — siapa pun bisa membuka
papan admin, tapi data pesanan tetap localStorage per browser sehingga tidak ada
data server yang bisa dibaca. Kalau ingin gate sungguhan: isi kredensial OAuth
Google, kosongkan `AUTH_TEST_LOGIN`, rebuild + restart.

## Verifikasi setelah deploy

1. Buka URL produksi (root `/`) -> katalog menampilkan **3 kartu poster**
   (Poster Promo Kuliner, Poster Kreator & Portofolio, Poster Toko Online) dan
   **2 kartu paket** (Satuan Rp50.000, Paket Hemat Rp100.000).
2. Isi brief + kontak di `/customizer/<templateId>` -> **Kirim Pesanan via
   WhatsApp** -> muncul nomor order berpola `UK-ORD-XXXX` + tombol **Buka
   WhatsApp** (link `wa.me`). Pastikan nomor tujuan di link adalah nomor Anda,
   bukan placeholder.
3. Buka `/orders?number=UK-ORD-8812` -> pesanan demo tampil (auto-lookup).
4. Buka `/admin/login` -> klik **Masuk dengan Google** dengan akun yang masuk
   `ADMIN_GOOGLE_EMAILS` -> kanban tampil dengan pesanan demo **UK-ORD-8812**;
   pindah status dari kanban dan kartu pindah kolom.

## Catatan penting (jujur soal batas aplikasi)

- **Data per perangkat.** Pesanan tersimpan di localStorage browser yang
  dipakai memesan. Perangkat/browser lain (termasuk perangkat admin) **tidak
  melihat** pesanan tersebut. Tidak ada sinkronisasi antar perangkat — ini
  memang demo tanpa backend.
- **Gate admin memverifikasi sesi JWT.** Proxy (`src/proxy.ts`) mendecode cookie
  `authjs.session-token` / `__Secure-authjs.session-token` dengan `AUTH_SECRET`
  lalu mencocokkan email ke `ADMIN_GOOGLE_EMAILS`; cookie palsu dan sesi customer
  ditolak. Ini tetap gate demo — sesi ada di cookie browser, **bukan keamanan
  produksi penuh** (lihat `docs/FRONTEND-ONLY.md`, amendemen 2026-12-07).
- **Data hilang bila cache browser dibersihkan** atau mode incognito ditutup.
  Itu perilaku normal localStorage.