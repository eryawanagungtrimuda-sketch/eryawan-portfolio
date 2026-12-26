import Link from 'next/link';
import AdminAuthGuard from '@/components/admin-auth-guard';
import AdminDashboardCMS from '@/components/admin-dashboard-cms';
import AdminLogoutButton from '@/components/admin-logout-button';
import AdminCvAccessRequests from '@/components/admin-cv-access-requests';
import AdminSiteDisplayMode from '@/components/admin-site-display-mode';

export default function AdminDashboardPage() {
  return (
    <AdminAuthGuard>
      <main id="admin-shell" className="min-h-screen bg-[#080807] px-4 py-10 font-sans text-[#F4F1EA] sm:px-5 md:px-8 lg:px-12">
        <div className="mx-auto max-w-6xl">
          <div className="flex flex-col gap-6 border-b border-white/10 pb-8 md:flex-row md:items-center md:justify-between">
            <div>
              <p className="font-mono text-[10px] font-black uppercase tracking-[0.42em] text-[#D4AF37]">Admin Dashboard</p>
              <h1 className="font-display mt-4 text-[2.1rem] font-normal leading-[1.05] tracking-[-0.03em] sm:text-[2.5rem] md:text-5xl">Kelola Portfolio</h1>
              <p className="mt-4 max-w-2xl text-base leading-7 text-white/55">
                Pantau status project, kelola konten, dan update portfolio tanpa menyentuh kode.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link href="/" className="rounded-2xl border border-white/10 px-4 py-2 font-mono text-[10px] font-black uppercase tracking-[0.16em] text-white/52 transition duration-300 hover:border-[#D4AF37]/35 hover:text-[#D4AF37]">
                  Lihat Website
                </Link>
                <Link href="/karya" className="rounded-2xl border border-white/10 px-4 py-2 font-mono text-[10px] font-black uppercase tracking-[0.16em] text-white/52 transition duration-300 hover:border-[#D4AF37]/35 hover:text-[#D4AF37]">
                  Lihat Semua Karya
                </Link>
                <Link href="/admin/case-history" className="rounded-2xl border border-white/10 px-4 py-2 font-mono text-[10px] font-black uppercase tracking-[0.16em] text-white/52 transition duration-300 hover:border-[#D4AF37]/35 hover:text-[#D4AF37]">
                  Case History
                </Link>
                <Link href="/admin/insights" className="rounded-2xl border border-white/10 px-4 py-2 font-mono text-[10px] font-black uppercase tracking-[0.16em] text-white/52 transition duration-300 hover:border-[#D4AF37]/35 hover:text-[#D4AF37]">
                  Kelola Wawasan
                </Link>
                <Link href="/admin/insights/new" className="rounded-2xl border border-white/10 px-4 py-2 font-mono text-[10px] font-black uppercase tracking-[0.16em] text-white/52 transition duration-300 hover:border-[#D4AF37]/35 hover:text-[#D4AF37]">
                  Tambah Wawasan
                </Link>
              
                <Link href="/admin/inquiries" className="rounded-2xl border border-white/10 px-4 py-2 font-mono text-[10px] font-black uppercase tracking-[0.16em] text-white/52 transition duration-300 hover:border-[#D4AF37]/35 hover:text-[#D4AF37]">
                  Inquiry Project
                </Link>
                <Link href="/admin/invoice-settings" className="rounded-2xl border border-[#D4AF37]/25 px-4 py-2 font-mono text-[10px] font-black uppercase tracking-[0.16em] text-[#D4AF37] transition duration-300 hover:border-[#D4AF37]/55">
                  Pengaturan Invoice
                </Link>
                <Link href="/admin/site-display-mode" className="rounded-2xl border border-[#D4AF37]/25 px-4 py-2 font-mono text-[10px] font-black uppercase tracking-[0.16em] text-[#D4AF37] transition duration-300 hover:border-[#D4AF37]/55">
                  Mode Website
                </Link>
              </div>
            </div>
            <AdminLogoutButton />
          </div>

          <AdminSiteDisplayMode />
          <AdminCvAccessRequests />
          <AdminDashboardCMS />
        </div>
      </main>
    </AdminAuthGuard>
  );
}
