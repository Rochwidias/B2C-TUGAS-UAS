'use client';

// Bahasa: TypeScript · file: src/components/ui/AuthProvider.tsx · client component.
// Pembungkus SessionProvider (next-auth/react) untuk seluruh aplikasi — dipasang
// di root layout supaya Header shop dan AdminShell sama-sama bisa memakai
// useSession/signIn/signOut tanpa provider ganda.
//
// Pola hydrasi: SessionProvider tidak mengubah HTML server (status awal
// 'loading' sama di server dan client), jadi tidak ada beda hidrasi — anak-anak
// tetap dirender server lewat prop `children`.

import type { ReactNode } from 'react';
import { SessionProvider } from 'next-auth/react';

export function AuthProvider({ children }: { children: ReactNode }) {
  return <SessionProvider>{children}</SessionProvider>;
}