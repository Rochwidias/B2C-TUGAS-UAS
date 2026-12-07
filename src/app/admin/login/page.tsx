import type { Metadata } from 'next';
import AdminLogin from '@/components/admin/AdminLogin';

export const metadata: Metadata = {
  title: 'Masuk Back Office',
  description:
    'Akses admin Aether Creative lewat akun Google (Auth.js): kelola papan pesanan, brief poster, dan penyerahan hasil produksi.',
  // Halaman login tidak boleh masuk indeks mesin telusur.
  robots: { index: false, follow: false },
};

export default function AdminLoginPage() {
  return <AdminLogin />;
}