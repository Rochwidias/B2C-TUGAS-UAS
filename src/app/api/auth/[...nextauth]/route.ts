// Bahasa: TypeScript · file: src/app/api/auth/[...nextauth]/route.ts · runtime: Node.js.
// Route handler Auth.js v5 — SATU-satunya API yang diizinkan kontrak
// docs/FRONTEND-ONLY.md §4 (perubahan kontrak 2026-12-07): /api/auth/*.
// GET/POST mencakup /api/auth/session, /signin/google, /callback/*, /signout, /csrf.
//
// Handler Auth.js membaca cookie/header request sehingga dynamic secara alami;
// tidak perlu (dan jangan menambah) segment config runtime/dynamic di sini.

import { handlers } from '@/auth';

export const { GET, POST } = handlers;