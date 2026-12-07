// scripts/ci-prepare-build.mjs — build OpenNext untuk CI Cloudflare Workers Builds.
// Node >= 18, dijalankan npm lifecycle `prepare` (npm ci maupun npm install).
//
// Kenapa ada file ini: project di dashboard Cloudflare TIDAK mengatur Build
// command, jadi Workers Builds cuma menjalankan `npm ci` lalu deploy command
// `npx wrangler deploy`. Wrangler pada proyek OpenNext langsung DELEGASI ke
// `opennextjs-cloudflare deploy` tanpa membangun dulu (fungsi
// maybeDelegateToOpenNextDeployCommand di wrangler: kalau open-next terdeteksi,
// ia return lebih dulu), sehingga deploy gagal dengan:
//   ERROR Could not find compiled Open Next config, did you run the build command?
// Build difilm di lifecycle `prepare` supaya `.open-next/` sudah ada sebelum
// deploy command berjalan.
//
// Gate: `WORKERS_CI=1` disuntikkan default ke CI container Workers Builds
// (developers.cloudflare.com/workers/ci-cd/builds/configuration — Default
// variables). Local tidak kena, jadi `npm install` di laptop tetap cepat.
//
// CATATAN: kalau nanti Build command diisi di dashboard (mis. `npm run build`),
// hapus script `prepare` dari package.json supaya build tidak jalan dua kali.
import { execSync } from "node:child_process";

if (process.env.WORKERS_CI !== "1") {
  console.log("[prepare] lokal: lewati build OpenNext (WORKERS_CI != 1).");
  process.exit(0);
}

console.log("[prepare] WORKERS_CI=1 → opennextjs-cloudflare build");
execSync("npx opennextjs-cloudflare build", { stdio: "inherit" });