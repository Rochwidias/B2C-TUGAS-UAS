'use client';

// Formulir login back office. Dipisah dari page.tsx supaya halaman tetap bisa
// mengekspor metadata (halaman 'use client' tidak boleh).
//
// Kontrak 2026-12-07 (docs/FRONTEND-ONLY.md §4): TIDAK ada lagi password
// admin123 dan TIDAK ada cookie admin_session. Admin masuk lewat Google
// (Auth.js v5, signIn('google')); tombol login test hanya dirender bila
// provider Credentials memang aktif di server (AUTH_TEST_LOGIN terisi "1"
// lewat GET /api/auth/providers, jadi tidak bergantung nilai env yang
// ter-bake saat build).

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { getProviders, signIn } from 'next-auth/react';
import { ThemeToggle } from '@/components/shop/ThemeToggle';
import { TEST_EMAIL } from '@/lib/auth-session';

/** Hanya path internal yang boleh jadi tujuan redirect setelah login. */
function safeFrom(value: string | null): string {
  if (!value) return '/admin';
  if (!value.startsWith('/admin')) return '/admin';
  if (value.startsWith('/admin/login')) return '/admin';
  return value;
}

// Pesan galat Auth.js (?error=...) diterjemahkan ke bahasa halaman.
const ERROR_MESSAGES: Record<string, string> = {
  CredentialsSignin: 'Login test ditolak: email tidak dikenali provider uji.',
  AccessDenied: 'Akses ditolak: email tidak masuk allowlist ADMIN_GOOGLE_EMAILS.',
  Configuration: 'Konfigurasi Auth.js bermasalah — periksa AUTH_SECRET dan env provider.',
  OAuthSignin: 'Memulai login Google gagal — periksa AUTH_GOOGLE_ID / AUTH_GOOGLE_SECRET.',
  OAuthCallback: 'Respons Google tidak diterima — periksa AUTH_GOOGLE_ID / AUTH_GOOGLE_SECRET.',
  OAuthAccountNotLinked: 'Akun Google belum tertaut. Gunakan email yang sama dengan sebelumnya.',
  Default: 'Gagal masuk. Coba lagi.',
};

function LoginForm() {
  // Param ?from= dan ?error= dibaca dari window.location di effect — sengaja
  // BUKAN lewat useSearchParams — supaya formulir tercetak penuh di HTML statis
  // tanpa fallback Suspense: tombol masuk tampil sejak domcontentloaded, bukan
  // baru setelah hidrasi (dulu menyebabkan race di uji gate dan login).
  const [from, setFrom] = useState('/admin');
  const [error, setError] = useState<string | null>(null);
  // null = belum tahu; provider Credentials hanya ada bila server menyalakan
  // AUTH_TEST_LOGIN terisi "1"
  const [providers, setProviders] = useState<Awaited<ReturnType<typeof getProviders>> | null>(null);
  const [busy, setBusy] = useState(false);

  // Pembacaan dibungkus microtask supaya tidak ada setState sinkron di effect
  // (react-hooks/set-state-in-effect) — pola yang sama dengan pemulihan brief
  // di CustomizerClient.
  useEffect(() => {
    let alive = true;
    Promise.resolve().then(() => {
      if (!alive) return;
      const params = new URLSearchParams(window.location.search);
      setFrom(safeFrom(params.get('from')));
      const code = params.get('error');
      if (code) {
        setError(ERROR_MESSAGES[code] ?? ERROR_MESSAGES.Default);
        // Buang ?error= dari URL supaya reload tidak mengulang pesan yang sama.
        params.delete('error');
        const query = params.toString();
        window.history.replaceState(
          null,
          '',
          `${window.location.pathname}${query ? `?${query}` : ''}`
        );
      }
    });
    return () => {
      alive = false;
    };
  }, []);

  // Daftar provider dari server: satu-satunya sumber yang benar-benar tahu
  // apakah login test aktif (env dibaca oleh route handler, bukan bundel client).
  useEffect(() => {
    let alive = true;
    getProviders()
      .then((list) => {
        if (alive) setProviders(list);
      })
      .catch(() => {
        // Gagal mengambil daftar provider → dianggap tidak tahu; tombol login
        // test tetap disembunyikan (null = belum diketahui).
        if (alive) setProviders(null);
      });
    return () => {
      alive = false;
    };
  }, []);

  function startLogin(provider: 'google' | 'credentials') {
    if (busy) return;
    setBusy(true);
    setError(null);
    // callbackUrl membawa kembali admin ke halaman asal (?from=).
    void signIn(provider, {
      callbackUrl: from,
      ...(provider === 'credentials' ? { email: TEST_EMAIL } : {}),
    }).catch(() => {
      setBusy(false);
      setError(ERROR_MESSAGES.Default);
    });
  }

  const testLoginEnabled = Boolean(providers?.credentials);

  return (
    <form className="flex flex-col" noValidate>
      <div className="flex items-baseline justify-between gap-2 border-b border-rule px-4 py-2.5">
        <h2 className="font-mono text-[10px] tracking-[0.14em] text-ink-soft uppercase">
          Lembar akses / 01
        </h2>
        <span aria-hidden="true" className="font-mono text-[10px] text-ink-soft">
          ★
        </span>
      </div>

      <div className="px-4 py-4">
        <p className="mb-2 text-[12.5px] leading-relaxed text-ink-soft">
          Masuk memakai akun Google resmi tim Aether Creative. Email yang masuk allowlist
          <span className="text-ink"> ADMIN_GOOGLE_EMAILS</span> membuka papan pesanan; akun
          Google lain tetap dilayani sebagai customer.
        </p>

        <button
          type="button"
          data-testid="signin-google"
          onClick={() => startLogin('google')}
          disabled={busy}
          className="flex min-h-11 w-full items-center justify-center gap-2 border border-ink bg-ink px-4 text-[12.5px] font-semibold text-paper transition hover:border-accent hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60"
        >
          <span aria-hidden="true" className="font-mono text-[13px] leading-none">
            G
          </span>
          Masuk dengan Google
        </button>

        {/* Pesan galat tampil inline: galat Auth.js (?error=) atau kegagalan lokal. */}
        <p
          role="alert"
          aria-live="polite"
          className={`mt-2 min-h-[1.25rem] text-[11px] leading-relaxed font-medium ${
            error ? 'text-danger' : 'text-ink-soft'
          }`}
        >
          {error ?? '\u00A0'}
        </p>

        {/* Login test e2e: hanya bila server menyalakan AUTH_TEST_LOGIN terisi "1"
            (terdeteksi dari /api/auth/providers), tidak pernah di dev/produksi. */}
        {testLoginEnabled ? (
          <button
            type="button"
            data-testid="test-login"
            onClick={() => startLogin('credentials')}
            disabled={busy}
            className="mt-1 flex min-h-11 w-full items-center justify-center gap-2 border border-rule bg-paper px-4 font-mono text-[10px] tracking-wide text-ink-soft uppercase transition hover:border-ink hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60"
          >
            Login test · {TEST_EMAIL}
          </button>
        ) : null}

        <p className="mt-3 border border-dashed border-rule px-2 py-1.5 text-[11px] text-ink-soft">
          Sesi berupa cookie JWT Auth.js yang diverifikasi proxy setiap request ke /admin —
          tanpa password yang dibagikan ke bundle client. Env: AUTH_SECRET, AUTH_GOOGLE_ID,
          AUTH_GOOGLE_SECRET, ADMIN_GOOGLE_EMAILS (README).
        </p>

        {from !== '/admin' ? (
          <p className="mt-1 font-mono text-[10px] leading-relaxed text-ink-soft">
            Setelah masuk Anda akan diarahkan ke <span className="text-ink">{from}</span>.
          </p>
        ) : null}
      </div>

      <div className="border-t border-rule px-4 py-2.5">
        <Link
          href="/"
          className="inline-flex min-h-11 items-center font-mono text-[10px] tracking-wide text-ink-soft uppercase underline decoration-rule underline-offset-4 transition hover:text-ink hover:decoration-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          ← Kembali ke situs customer
        </Link>
      </div>
    </form>
  );
}

export default function AdminLogin() {
  return (
    <div className="flex min-h-screen flex-col bg-paper text-ink">
      <div className="flex items-center justify-between gap-3 border-b border-ink px-4 py-2.5 sm:px-6">
        <p className="font-mono text-[10px] tracking-wider text-ink-soft uppercase">
          Aether Creative / back office
        </p>
        <ThemeToggle />
      </div>

      <main
        id="konten"
        className="mx-auto flex w-full max-w-[1100px] flex-1 flex-col justify-center gap-6 px-4 py-10 sm:px-6 lg:flex-row lg:items-stretch lg:gap-0 lg:py-14"
      >
        {/* Panel keterangan: band tinta penuh sebagai kontraposisi editorial. */}
        <section className="relative border-[1.5px] border-ink bg-ink px-5 py-6 text-paper lg:max-w-[46%] lg:border-r-0 lg:px-7 lg:py-8">
          <span
            aria-hidden="true"
            className="absolute top-2 right-3 font-mono text-[11px] leading-none text-paper/60"
          >
            +
          </span>
          <p className="font-mono text-[10px] tracking-wider text-paper/70 uppercase">
            Akses terbatas
          </p>
          <h1 className="mt-3 text-3xl leading-[0.95] font-semibold tracking-tight sm:text-[38px]">
            Meja kerja
            <br />
            <span className="font-serif italic">produksi</span>
          </h1>
          <p className="mt-4 max-w-[38ch] text-[12.5px] leading-relaxed text-paper/85">
            Papan pesanan, berkas brief poster, dan penyerahan hasil cetak. Hanya untuk tim editor
            dan admin Aether Creative.
          </p>

          <dl className="mt-6 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-paper/25 pt-4 font-mono text-[10.5px]">
            <div>
              <dt className="tracking-wide text-paper/60 uppercase">Sesi</dt>
              <dd className="mt-0.5 text-paper">Cookie JWT Auth.js</dd>
            </div>
            <div>
              <dt className="tracking-wide text-paper/60 uppercase">Masuk</dt>
              <dd className="mt-0.5 text-paper">Google OAuth</dd>
            </div>
            <div>
              <dt className="tracking-wide text-paper/60 uppercase">Status</dt>
              <dd className="mt-0.5 text-paper">5 tahap produksi</dd>
            </div>
            <div>
              <dt className="tracking-wide text-paper/60 uppercase">Format</dt>
              <dd className="mt-0.5 text-paper">Poster + ZIP</dd>
            </div>
          </dl>
        </section>

        {/* Panel formulir: kartu kertas dengan garis registrasi di sudut. */}
        <div className="reg-mark relative min-w-0 flex-1 border-[1.5px] border-ink bg-surface px-4 py-5 sm:px-6 sm:py-7">
          <p className="mb-3 font-mono text-[10px] tracking-wider text-ink-soft uppercase">
            Formulir masuk
          </p>
          <LoginForm />
        </div>
      </main>
    </div>
  );
}