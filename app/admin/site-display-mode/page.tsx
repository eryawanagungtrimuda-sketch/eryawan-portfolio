import Link from 'next/link';
import AdminAuthGuard from '@/components/admin-auth-guard';
import AdminSiteDisplayMode from '@/components/admin-site-display-mode';
import ContextualBackButton from '@/components/contextual-back-button';

export default function AdminSiteDisplayModePage() {
  return (
    <AdminAuthGuard>
      <main id="admin-shell" className="min-h-screen bg-[#080807] px-5 py-10 font-sans text-[#F4F1EA] md:px-10 lg:px-16">
        <div className="mx-auto max-w-5xl">
          <ContextualBackButton fallbackHref="/admin/dashboard" label="← Kembali ke Dashboard" className="font-mono text-[10px] font-black uppercase tracking-[0.28em] text-white/35 hover:text-[#D4AF37]" />
          <h1 className="mt-4 text-4xl">Mode Website</h1>
          <p className="mt-2 max-w-3xl text-sm text-white/65">Atur apakah website menampilkan CTA layanan bisnis atau fokus pada portofolio profesional selama proses melamar kerja.</p>
          <div className="mt-8"><AdminSiteDisplayMode /></div>
          <div className="mt-6">
            <Link href="/" className="inline-flex rounded-xl border border-white/10 px-4 py-3 text-xs font-bold uppercase tracking-wide text-white/70 transition hover:border-[#D4AF37]/40 hover:text-[#D4AF37]">
              Lihat Website
            </Link>
          </div>
        </div>
      </main>
    </AdminAuthGuard>
  );
}
