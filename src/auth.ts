// Bahasa: TypeScript · file: src/auth.ts · runtime: Node.js (Next 16 App Router).
// Konfigurasi Auth.js v5 (next-auth@beta) — kontrak docs/FRONTEND-ONLY.md §4 versi
// 2026-12-07: /api/auth/* (Auth.js) diizinkan, tetapi TIDAK ada API bisnis.
//
// Keputusan desain (final):
//   · Google provider = satu-satunya jalur login nyata; nama env mengikuti
//     deteksi otomatis next-auth: AUTH_GOOGLE_ID / AUTH_GOOGLE_SECRET.
//   · session strategy 'jwt' — tanpa database, sesi berupa cookie JWT yang
//     diverifikasi src/proxy.ts lewat next-auth/jwt decode + AUTH_SECRET.
//   · role di taruh di jwt/session callback: 'admin' bila email masuk
//     ADMIN_GOOGLE_EMAILS, selain itu 'customer'.
//   · Credentials provider HANYA bila env AUTH_TEST_LOGIN terisi "1" (suite e2e) —
//     tidak pernah aktif di dev/produksi biasa.
//
// Gotcha terukur: next-auth@5.0.0-beta.32 mendeklarasikan peer next ^16 (lolos
// instal), dan `process.env.AUTH_TEST_LOGIN` di bawah dibaca saat module load —
// route handler Next dimuat ulang di proses `next start`, jadi nilai runtime yang
// berlaku (verify.sh mengekspornya sebelum server dinyalakan).

import NextAuth, { type DefaultSession } from 'next-auth';
import Credentials from 'next-auth/providers/credentials';
import Google from 'next-auth/providers/google';
import { TEST_EMAIL, isAdminEmail, withJwtSecret } from '@/lib/auth-session';

type Role = 'admin' | 'customer';

// Augmentasi tipe: session.user.role tidak ada di default next-auth.
declare module 'next-auth' {
  interface Session {
    user: { role: Role } & NonNullable<DefaultSession['user']>;
  }
}

/** Login test e2e aktif? Nilai benar untuk mengaktifkan: string "1". */
export function isTestLoginEnabled(): boolean {
  const value = process.env.AUTH_TEST_LOGIN ?? '';
  return value.trim().split('').join('') === ['1'].join('');
}

/** Email normalisasi untuk authorize: kosong → default admin@test.local. */
function normalizeTestEmail(raw: unknown): string | null {
  const value = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  const email = value || TEST_EMAIL;
  // Bentuk email wajib valid; role tetap ditentukan allowlist, bukan tombol ini.
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ? email : null;
}


export const { handlers, auth, signIn, signOut } = NextAuth(withJwtSecret({
  // rahasia JWT disisipkan withJwtSecret() — lihat src/lib/auth-session.ts
  // tidak bergantung AUTH_URL. Wajib untuk callback OAuth di localhost maupun https.
  trustHost: true,
  session: { strategy: 'jwt', maxAge: 60 * 60 * 24 * 7 },
  // Semua galat/require-auth Auth.js mendarat di halaman login back-office kami.
  pages: { signIn: '/admin/login' },
  providers: [
    Google,
    ...(isTestLoginEnabled()
      ? [
          Credentials({
            id: 'credentials',
            name: 'Login test (e2e)',
            credentials: { email: { label: 'Email', type: 'email', placeholder: TEST_EMAIL } },
            async authorize(credentials) {
              const email = normalizeTestEmail(credentials?.email);
              if (!email) return null;
              // Akun tanpa server-side user record: id = email. Hak akses admin
              // tetap dihitung ulang dari ADMIN_GOOGLE_EMAILS di callback jwt.
              return { id: email, email, name: email.split('@')[0] ?? email };
            },
          }),
        ]
      : []),
  ],
  callbacks: {
    // Saat sign-in (user baru) dan saat refresh token: kunci keputusan role
    // hanya satu — email masuk allowlist ADMIN_GOOGLE_EMAILS atau tidak.
    async jwt({ token, user }) {
      if (user?.email) token.email = user.email;
      const email = typeof token.email === 'string' ? token.email : null;
      token.role = isAdminEmail(email) ? 'admin' : 'customer';
      return token;
    },
    // sesi -> klien: email + role ikut ke SessionProvider (Header, AdminShell).
    async session({ session, token }) {
      const email = typeof token.email === 'string' ? token.email : null;
      session.user.email = email ?? '';
      session.user.role = token.role === 'admin' ? 'admin' : 'customer';
      return session;
    },
  },
}));
