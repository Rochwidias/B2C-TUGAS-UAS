import { defineCloudflareConfig } from "@opennextjs/cloudflare";

// Konfigurasi default adapter Cloudflare. Tanpa file ini build CI menjalankan
// `migrate` ulang tiap deploy dan menulis ulang wrangler.jsonc (lihat komentar
// di wrangler.jsonc — itu sumber error binding 10143).
//
// Cache (R2/DO) sengaja tidak dipasang: aplikasi frontend-only, halaman statis +
// partial prerender, tidak ada on-demand revalidation. Warning "Failed to set up
// cache" saat migrate itu tidak berpengaruh ke fungsi.
export default defineCloudflareConfig();