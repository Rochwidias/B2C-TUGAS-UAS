'use client';

// Bahasa: TypeScript · file: src/components/shop/AccountMenu.tsx · client component.
// Identitas Google opsional di Header shop (keputusan desain #2): customer BOLEH
// masuk Google, tetapi alur lacak pesanan via nomor order TIDAK berubah — tombol
// ini murni pelengkap, tidak ada data yang dikunci di baliknya.
//
// Status 'loading' dirender sebagai kotak berukuran sama supaya tidak ada
// pergeseran layout maupun beda hidrasi (server juga 'loading').

import { useSession, signIn, signOut } from 'next-auth/react';

/** Path sekarang jadi tujuan kembali setelah masuk/keluar. */
function currentPath(): string {
  if (typeof window === 'undefined') return '/';
  return `${window.location.pathname}${window.location.search}`;
}

export function AccountMenu() {
  const { data: session, status } = useSession();

  if (status === 'loading') {
    return (
      <span
        aria-hidden="true"
        className="inline-flex min-h-9 items-center border border-rule px-2.5 font-mono text-[10px] tracking-wide text-ink-soft/60 uppercase"
      >
        •••
      </span>
    );
  }

  if (!session?.user) {
    return (
      <button
        type="button"
        data-testid="shop-signin"
        onClick={() => void signIn('google', { callbackUrl: currentPath() })}
        className="inline-flex min-h-9 items-center border border-rule px-2.5 font-mono text-[10px] tracking-wide text-ink-soft uppercase transition hover:border-ink hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        Masuk
      </button>
    );
  }

  return (
    <div className="flex items-center gap-1.5">
      <span
        title={session.user.email ?? undefined}
        data-testid="shop-account"
        className="hidden max-w-[7rem] truncate font-mono text-[10px] tracking-wide text-ink-soft sm:block"
      >
        {session.user.email || 'Akun Google'}
      </span>
      <button
        type="button"
        data-testid="shop-signout"
        onClick={() => void signOut({ callbackUrl: '/' })}
        className="inline-flex min-h-9 items-center border border-rule px-2.5 font-mono text-[10px] tracking-wide text-ink-soft uppercase transition hover:border-danger hover:text-danger focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        Keluar
      </button>
    </div>
  );
}