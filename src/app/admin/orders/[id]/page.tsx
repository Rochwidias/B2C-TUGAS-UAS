import type { Metadata } from 'next';
import AdminOrderDetail from '@/components/admin/AdminOrderDetail';

// Rute ini bergantung pada param request, jadi dirender saat diminta (dynamic).
// Catatan: `export const instant = false` (config khusus Cache Components) sudah
// dihapus bersama cacheComponents — PPR tidak jalan di runtime Cloudflare Workers.

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const shortId = id.slice(0, 8).toUpperCase();
  return {
    title: `Detail Order ${shortId}`,
    description:
      'Berkas order back office Aether Creative: brief poster, editor konten poster, daftar semua brief, form update status, dan penyerahan hasil produksi.',
    robots: { index: false, follow: false },
  };
}

export default async function AdminOrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <AdminOrderDetail orderId={id} />;
}