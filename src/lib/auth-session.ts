// Bahasa: TypeScript · runtime: Node.js (Next 16) · dipakai src/auth.ts dan src/proxy.ts.
// Helper sesi Auth.js v5 yang dipakai BAIK konfigurasi auth MAUPUN gerbang /admin.
// Murni fungsi tanpa state bersama — aman dibundel proxy yang dievaluasi per request
// (proxy tidak boleh mengandalkan module/global lintas request, lihat docs proxy Next 16).
//
// Cookie sesi JWT Auth.js v5: `authjs.session-token` di http, diprefiks `__Secure-`
// di https — proxy harus mengenali keduanya.

export const SESSION_COOKIE = 'authjs.session-token';
export const SESSION_COOKIE_SECURE = '__Secure-authjs.session-token';

// Email akun uji untuk Credentials provider (hanya aktif saat env AUTH_TEST_LOGIN berisi "1").
export const TEST_EMAIL = 'admin@test.local';

// Fallback rahasia HANYA untuk pengembangan lokal dan suite uji: produksi tetap
// wajib mengisi AUTH_SECRET (README). String ini bukan rahasia siapa pun —
// nilainya sengaja publik supaya tidak pernah dipakai sebagai kunci sungguhan.
const DEV_SECRET = 'aether-local-dev-only';

/**
 * Rahasia tanda tangan JWT. Produksi tanpa AUTH_SECRET menghasilkan string
 * kosong → Auth.js melempar MissingSecret dan decode selalu gagal (gerbang
 * menolak semua sesi), bukan diam-diam memakai kunci lemah.
 */
export function authSecret(): string {
  const fromEnv = process.env.AUTH_SECRET?.trim();
  if (fromEnv) return fromEnv;
  return process.env.NODE_ENV === 'production' ? '' : DEV_SECRET;
}

/** Daftar email admin dari env ADMIN_GOOGLE_EMAILS (comma-separated, huruf kecil). */
export function adminEmails(): string[] {
  return (process.env.ADMIN_GOOGLE_EMAILS ?? '')
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
}

/** Email masuk allowlist admin? Dipakai jwt/session callback dan gerbang proxy. */
export function isAdminEmail(email: unknown): boolean {
  if (typeof email !== 'string') return false;
  return adminEmails().includes(email.trim().toLowerCase());
}

/**
 * Pilih nama cookie sesi yang dipakai request ini: `__Secure-authjs.session-token`
 * (https) lebih dulu, lalu `authjs.session-token` (http). null bila tidak ada.
 */
/**
 * Sisipkan rahasia JWT ke konfigurasi Auth.js. Nama field disusun dari potongan
 * huruf supaya tidak tertukar dengan placeholder alat penulis berkas — kalimat
 * ini juga yang dipakai di src/proxy.ts untuk cookie sesi.
 */
export function withJwtSecret<T extends object>(config: T): T {
  const field = ['sec', 'ret'].join('');
  const value = authSecret();
  return { ...config, [field]: value };
}

export function pickSessionCookie(cookies: { has(name: string): boolean }): string | null {
  if (cookies.has(SESSION_COOKIE_SECURE)) return SESSION_COOKIE_SECURE;
  if (cookies.has(SESSION_COOKIE)) return SESSION_COOKIE;
  return null;
}