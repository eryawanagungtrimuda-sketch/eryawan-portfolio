'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createSupabaseBrowserClient } from '@/lib/supabase';
import type { ProjectInquiry, ProjectInquiryProposalDraft } from '@/lib/types';
import { ProposalDraftRenderer } from '@/components/proposal-draft-renderer';

const fallbackText = 'Belum diisi';
const formatDate = (value: string) =>
  new Date(value).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });

function clean(value?: string | null) {
  const trimmed = value?.trim();
  return trimmed || '';
}

function proposalDisplayTitle(value: string) {
  return clean(value).replace(/^Draft Proposal Awal\\s*[—-]\\s*/i, '').trim() || 'Proposal Desain Interior';
}

export default function AdminProposalDraftExport({ id, draftId }: { id: string; draftId: string }) {
  const router = useRouter();
  const [inquiry, setInquiry] = useState<ProjectInquiry | null>(null);
  const [draft, setDraft] = useState<ProjectInquiryProposalDraft | null>(null);
  const [error, setError] = useState('');

  const authedFetch = async (url: string) => {
    const supabase = createSupabaseBrowserClient();
    const { data: { session } } = await supabase.auth.getSession();
    return fetch(url, {
      headers: { 'Content-Type': 'application/json', Authorization: \`Bearer \${session?.access_token || ''}\` },
    });
  };

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [inquiryRes, draftRes] = await Promise.all([
          authedFetch(\`/api/project-inquiries/\${id}\`),
          authedFetch(\`/api/project-inquiries/\${id}/proposal-drafts/\${draftId}\`),
        ]);
        const inquiryJson = await inquiryRes.json();
        const draftJson = await draftRes.json();
        if (!active) return;
        if (!inquiryRes.ok) setError(inquiryJson.error || 'Gagal memuat data proyek.');
        else setInquiry(inquiryJson.data as ProjectInquiry);
        if (!draftRes.ok) setError(draftJson.error || 'Versi proposal tidak ditemukan.');
        else setDraft(draftJson.data as ProjectInquiryProposalDraft);
      } catch {
        if (active) setError('Proposal belum dapat dimuat. Silakan muat ulang halaman.');
      }
    }
    load();
    return () => { active = false; };
  }, [id, draftId]);

  const preparedFor = useMemo(() => {
    if (!inquiry) return '';
    return clean(inquiry.perusahaan) || clean(inquiry.nama);
  }, [inquiry]);

  if (error && (!draft || !inquiry))
    return <div className="rounded-xl border border-red-400/25 bg-red-500/10 p-4 text-sm text-red-200">{error}</div>;
  if (!inquiry || !draft) return <p className="text-white/60">Memuat proposal...</p>;

  const isFinal = draft.status === 'final';
  const clientLocation = clean(inquiry.lokasi_project);
  const clientName = clean(inquiry.nama);
  const proposalDate = formatDate(draft.created_at);

  return (
    <div className="mx-auto max-w-4xl space-y-5 pb-20 font-sans text-[#171717]">
      <style jsx global>{\`
        @page { size: A4; margin: 16mm 17mm 18mm; }
        @media print {
          html, body { background: #fff !important; color: #171717 !important; }
          body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          #admin-shell, main { background: #fff !important; color: #171717 !important; padding: 0 !important; }
          .no-print { display: none !important; }
          .proposal-paper { border: 0 !important; border-radius: 0 !important; box-shadow: none !important; padding: 0 !important; max-width: none !important; }
          .proposal-body { font-size: 10.5pt !important; line-height: 1.55 !important; }
          .proposal-body h3 { break-after: avoid; page-break-after: avoid; }
          .proposal-body p, .proposal-body li { orphans: 3; widows: 3; }
          .proposal-signoff { break-inside: avoid; page-break-inside: avoid; }
          a { color: inherit !important; text-decoration: none !important; }
        }
      \`}</style>

      {!isFinal ? (
        <section className="no-print rounded-2xl border border-amber-400/40 bg-amber-400/10 p-4 text-sm text-amber-100">
          <p className="font-semibold">Versi ini belum berstatus Final.</p>
          <p className="mt-1 text-white/75">Untuk menjaga agar dokumen yang diberikan kepada klien benar-benar versi resmi, tetapkan status Final terlebih dahulu di Riwayat Proposal.</p>
        </section>
      ) : null}

      <article className="proposal-paper rounded-2xl border border-neutral-200 bg-white p-8 shadow-sm sm:p-10">
        <header className="border-b-2 border-black pb-5">
          <div className="flex items-center gap-4">
            <svg aria-label="Logo EA Eryawan Studio" role="img" viewBox="0 0 64 64" className="h-14 w-14 shrink-0" xmlns="http://www.w3.org/2000/svg"><rect width="64" height="64" rx="14" fill="#fff"/><rect x="5" y="5" width="54" height="54" rx="12" fill="#fff" stroke="#111" strokeWidth="2"/><path d="M19 16v32M19 16h19M19 32h16M19 48h19" fill="none" stroke="#111" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round"/><path d="M38 48 47 16l10 32M42 36h11" fill="none" stroke="#111" strokeWidth="4.4" strokeLinecap="round" strokeLinejoin="round"/></svg>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-neutral-600">ERYAWAN AGUNG</p>
              <p className="mt-1 text-sm text-neutral-700">Interior Design &amp; Visualization</p>
            </div>
            <p className="hidden text-right text-[10px] uppercase tracking-[0.16em] text-neutral-500 sm:block">Proposal Resmi</p>
          </div>
          <h1 className="mt-7 text-center text-2xl font-bold tracking-wide text-black sm:text-3xl">PROPOSAL DESAIN INTERIOR</h1>
          <p className="mt-2 text-center text-sm text-neutral-600">{proposalDisplayTitle(draft.title)}</p>
        </header>

        <section className="mt-6 grid gap-3 border-b border-neutral-200 pb-5 text-sm sm:grid-cols-2">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-neutral-500">Disusun untuk</p>
            <p className="mt-1 font-semibold text-black">{preparedFor || fallbackText}</p>
            {clientName && clientName !== preparedFor ? <p className="mt-0.5 text-neutral-700">{clientName}</p> : null}
          </div>
          <div className="sm:text-right">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-neutral-500">Tanggal proposal</p>
            <p className="mt-1 text-neutral-800">{proposalDate}</p>
            {clientLocation ? <p className="mt-0.5 text-neutral-600">{clientLocation}</p> : null}
          </div>
        </section>

        <section className="proposal-body mt-6 text-[14px] leading-7 text-neutral-900">
          <ProposalDraftRenderer content={draft.draft_content} variant="pdf" />
        </section>

        <footer className="proposal-signoff mt-9 border-t border-neutral-300 pt-5">
          <p className="text-sm text-neutral-700">Terima kasih atas kesempatan dan kepercayaan yang diberikan. Kami menantikan kesempatan untuk berkolaborasi dalam mewujudkan ruang yang sesuai dengan kebutuhan Anda.</p>
          <p className="mt-6 font-semibold text-black">Eryawan Agung</p>
          <p className="text-sm text-neutral-600">Interior Design &amp; Visualization</p>
        </footer>
      </article>

      <section className="no-print sticky bottom-3 rounded-2xl border border-white/15 bg-[#111110]/95 p-4 text-white shadow-xl backdrop-blur">
        <p className="mb-3 text-sm text-white/75">
          {isFinal
            ? 'Periksa pratinjau ini, lalu pilih Print / Simpan PDF dan pilih kertas A4 pada dialog cetak.'
            : 'Unduhan PDF resmi dinonaktifkan sampai versi proposal ditetapkan sebagai Final.'}
        </p>
        <div className="flex flex-wrap gap-2">
          <button disabled={!isFinal} onClick={() => window.print()} className="rounded-full border border-[#D4AF37]/50 px-4 py-2 text-sm font-semibold text-[#D4AF37] disabled:cursor-not-allowed disabled:opacity-40">Print / Simpan PDF</button>
          <button onClick={() => router.back()} className="rounded-full border border-white/20 px-4 py-2 text-sm">Kembali</button>
          <Link href={\`/admin/inquiries/\${id}\`} className="rounded-full border border-white/20 px-4 py-2 text-sm">Detail Inquiry</Link>
        </div>
      </section>
    </div>
  );
}
