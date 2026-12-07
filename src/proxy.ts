import { NextResponse, type NextRequest } from 'next/server';
import { decode } from 'next-auth/jwt';
import { authSecret, isAdminEmail, pickSessionCookie } from '@/lib/auth-session';

// Gerbang back-office (docs/FRONTEND-ONLY.md §4 versi 2026-12-07): login admin
// kini Google via Auth.js, jadi proxy MEMVERIFIKASI sesi — bukan sekadar
// memeriksa keberadaan cookie.
//
// Mekanisme: ambil cookie JWT `authjs.session-token` (atau `__Secure-authjs.session-token`
// di https) → decode dengan AUTH_SECRET lewat next-auth/jwt → email hasil decode
// diverifikasi terhadap allowlist ADMIN_GOOGLE_EMAILS. Tanpa cookie, cookie palsu,
// sesi customer, atau secret tidak cocok → redirect /admin/login?from=...
// Halaman /admin/login selalu lolos gate supaya tidak pernah berputar ke dirinya
// sendiri.
//
// Catatan Next.js 16: `middleware.ts` deprecated diganti `proxy.ts` dan file ini
// WAJIB berada di `src/` (satu level dengan `app/`) — di root proyek ia tidak
// pernah dimuat. Cache Components melarang export runtime/dynamic di route
// segment; proxy hanya memakai `matcher`, bukan segment config semacam itu.

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Halaman login selalu bisa dibuka — tanpa pengecualian ini, kunjungan tanpa
  // sesi valid ke /admin/login akan diarahkan ke dirinya sendiri tanpa akhir.
  if (pathname === '/admin/login') return NextResponse.next();

  const cookieName = pickSessionCookie(request.cookies);
  const raw = cookieName ? request.cookies.get(cookieName)?.value : undefined;

  let allowed = false;
  if (raw && cookieName) {
    try {
      // decode melempar/batal untuk token rusak, tanda tangan salah, atau
      // AUTH_SECRET kosong — semuanya berarti sesi tidak sah.
      const token = await decode({ token: raw, secret: authSecret(), salt: cookieName });
      allowed = isAdminEmail(token?.email);
    } catch {
      allowed = false;
    }
  }

  if (allowed) return NextResponse.next();

  // Tanpa sesi admin valid → ke login, membawa path asal supaya AdminLogin bisa
  // mengembalikan admin ke halaman yang sama setelah masuk.
  const loginUrl = new URL('/admin/login', request.url);
  loginUrl.searchParams.set('from', pathname);
  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: ['/admin/:path*'],
};