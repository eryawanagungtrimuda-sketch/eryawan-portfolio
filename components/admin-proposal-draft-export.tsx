'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createSupabaseBrowserClient } from '@/lib/supabase';
import type { Project, ProjectInquiry, ProjectInquiryProposalDraft } from '@/lib/types';
import { ProposalDraftRenderer } from '@/components/proposal-draft-renderer';

const FALLBACK_IMAGE = 'https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=1800&q=85';
const clean = (value?: string | null) => value?.trim() || '';
const formatDate = (value: string) =>
  new Date(value).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
const rupiah = (value: number) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(value);

function firstMatch(content: string, pattern: RegExp) {
  return content.match(pattern)?.[1]?.trim() || '';
}
function removeMarkdown(value: string) {
  return value.replace(/^[-*•]\s*/, '').replace(/\*\*/g, '').trim();
}
function getScopeItems(content: string) {
  const lines = content.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const start = lines.findIndex((line) => /lingkup pekerjaan|ruang lingkup|hasil yang disepakati/i.test(line.replace(/^#+\s*/, '').replace(/\*\*/g, '')));
  if (start < 0) return [
    'Pemodelan 3D dan visualisasi interior sesuai kebutuhan proyek.',
    'Hasil render digital sesuai paket yang disepakati.',
    'Revisi mengikuti ketentuan paket desain.',
  ];
  const items: string[] = [];
  for (const line of lines.slice(start + 1)) {
    if (/^#{1,3}\s|^\*\*[^*]+\*\*:?$/.test(line)) break;
    if (/^[-*•]\s/.test(line)) items.push(removeMarkdown(line));
    else if (/^\d+\.\s/.test(line)) items.push(line.replace(/^\d+\.\s*/, '').replace(/\*\*/g, '').trim());
    if (items.length >= 7) break;
  }
  return items.length ? items : [
    'Pemodelan 3D dan visualisasi interior sesuai kebutuhan proyek.',
    'Hasil render digital sesuai paket yang disepakati.',
    'Revisi mengikuti ketentuan paket desain.',
  ];
}
function getProjectLabel(title: string, inquiry: ProjectInquiry) {
  const cleaned = title.replace(/^Draft Proposal Awal\s*[—-]\s*/i, '').trim();
  if (cleaned && !/^proposal desain interior$/i.test(cleaned)) return cleaned;
  const type = clean(inquiry.jenis_proyek) || 'Interior';
  const location = clean(inquiry.lokasi_project);
  return location ? `${type} — ${location}` : type;
}
function getHeroProjectImage(projects: Project[]) {
  const residential = projects.find((project) => /residential|hunian|rumah/i.test(`${project.title} ${project.category || ''} ${project.design_category || ''}`) && project.cover_image);
  return residential?.cover_image || projects.find((project) => project.cover_image)?.cover_image || FALLBACK_IMAGE;
}

export default function AdminProposalDraftExport({ id, draftId }: { id: string; draftId: string }) {
  const router = useRouter();
  const [inquiry, setInquiry] = useState<ProjectInquiry | null>(null);
  const [draft, setDraft] = useState<ProjectInquiryProposalDraft | null>(null);
  const [heroImage, setHeroImage] = useState(FALLBACK_IMAGE);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function authedFetch(url: string) {
      const supabase = createSupabaseBrowserClient();
      const { data: { session } } = await supabase.auth.getSession();
      return fetch(url, { headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token || ''}` } });
    }
    async function load() {
      try {
        const [inquiryRes, draftRes, projectsRes] = await Promise.all([
          authedFetch(`/api/project-inquiries/${id}`),
          authedFetch(`/api/project-inquiries/${id}/proposal-drafts/${draftId}`),
          fetch('/api/projects', { cache: 'no-store' }).catch(() => null),
        ]);
        const inquiryJson = await inquiryRes.json();
        const draftJson = await draftRes.json();
        let projects: Project[] = [];
        if (projectsRes?.ok) {
          const projectsJson = await projectsRes.json();
          projects = Array.isArray(projectsJson.projects) ? projectsJson.projects : [];
        }
        if (!active) return;
        if (!inquiryRes.ok) setError(inquiryJson.error || 'Gagal memuat data proyek.');
        else setInquiry(inquiryJson.data as ProjectInquiry);
        if (!draftRes.ok) setError(draftJson.error || 'Versi proposal tidak ditemukan.');
        else setDraft(draftJson.data as ProjectInquiryProposalDraft);
        setHeroImage(getHeroProjectImage(projects));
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

  if (error && (!draft || !inquiry)) return <div className="rounded-xl border border-red-400/25 bg-red-500/10 p-4 text-sm text-red-200">{error}</div>;
  if (!inquiry || !draft) return <p className="text-white/60">Memuat proposal...</p>;

  const isFinal = draft.status === 'final';
  const content = draft.draft_content || '';
  const clientLocation = clean(inquiry.lokasi_project);
  const proposalDate = formatDate(draft.created_at);
  const projectLabel = getProjectLabel(draft.title, inquiry);
  const areaRaw = clean(inquiry.estimasi_luas);
  const areaValue = Number.parseFloat(areaRaw.replace(/[^0-9,.]/g, '').replace(',', '.'));
  const areaLabel = areaRaw ? (/m²|m2|meter/i.test(areaRaw) ? areaRaw : `${areaRaw} m²`) : '';
  const packageLabel = firstMatch(content, /(?:rekomendasi paket|paket)\s*:?\s*(?:\*\*)?([^\n.]+)/i) || clean(inquiry.paket_id) || 'Sesuai proposal';
  const currencyMatches = content.match(/Rp\s*[0-9][0-9.,]*/gi) || [];
  const totalRaw = currencyMatches.length ? currencyMatches[currencyMatches.length - 1].replace(/^Rp\s*/i, '') : firstMatch(content, /(?:total biaya|biaya total)\s*:?\s*([0-9][0-9.,]*)/i);
  const parsedTotal = totalRaw ? Number(totalRaw.replace(/[.,]/g, '')) : NaN;
  const totalCost = Number.isFinite(parsedTotal) && parsedTotal > 0 ? parsedTotal : (Number.isFinite(areaValue) && areaValue > 0 && /opsi 2|3d modeling/i.test(packageLabel) ? areaValue * 50000 : 0);
  const scopeItems = getScopeItems(content);
  const timeline = firstMatch(content, /(?:jadwal pengerjaan|jadwal|target waktu pengerjaan)\s*:?\s*([^\n]+)/i) || 'Mengikuti kesepakatan bersama setelah pembayaran termin pertama.';
  const bodyWithoutHeading = content.replace(/^\s*(?:#\s*)?PROPOSAL DESAIN INTERIOR\s*\n?/i, '');
  const clientDisplay = /^(test|uji|dummy|simulasi)\b/i.test(preparedFor) ? 'Calon Klien' : (preparedFor || 'Calon Klien');
  const projectForRenderer = bodyWithoutHeading;

  return (
    <div className="mx-auto max-w-5xl space-y-5 pb-20 font-sans text-[#171717]">
      <style jsx global>{`
        @page { size: A4; margin: 0; }
        @media print {
          html, body { background: #fff !important; color: #111 !important; margin: 0 !important; padding: 0 !important; }
          body { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
          body * { visibility: hidden !important; }
          #proposal-print-root, #proposal-print-root * { visibility: visible !important; }
          #proposal-print-root { position: absolute !important; inset: 0 auto auto 0 !important; width: 210mm !important; max-width: none !important; margin: 0 !important; border: 0 !important; border-radius: 0 !important; box-shadow: none !important; }
          /* Override the admin-wide print rule that resets #proposal-print-root padding to zero. */
          #proposal-print-root.proposal-sheet { box-sizing: border-box !important; width: 210mm !important; min-height: 297mm !important; padding: 10mm 12mm 9mm !important; }
          .no-print { display: none !important; }
          .proposal-sheet { width: 210mm !important; min-height: 297mm !important; padding: 10mm 12mm 9mm !important; }
          .proposal-hero-image { height: 67mm !important; }
          .proposal-section { break-inside: avoid; page-break-inside: avoid; }
          a { color: inherit !important; text-decoration: none !important; }
        }
      `}</style>

      {!isFinal && <section className="no-print rounded-2xl border border-amber-400/40 bg-amber-400/10 p-4 text-sm text-amber-100"><p className="font-semibold">Versi ini belum berstatus Final.</p><p className="mt-1 text-white/75">Tetapkan status Final terlebih dahulu sebelum mencetak dokumen resmi.</p></section>}

      <article id="proposal-print-root" className="proposal-sheet mx-auto w-full max-w-[210mm] overflow-hidden border border-neutral-200 bg-white px-7 py-7 shadow-sm sm:px-10">
        <header className="flex items-start gap-4 border-b border-neutral-300 pb-4">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <svg aria-label="Logo EA Eryawan Studio" role="img" viewBox="0 0 64 64" className="h-12 w-12 shrink-0" xmlns="http://www.w3.org/2000/svg"><rect width="64" height="64" rx="12" fill="#fff"/><rect x="5" y="5" width="54" height="54" rx="12" fill="#fff" stroke="#111" strokeWidth="2.5"/><path d="M19 16v32M19 16h19M19 32h16M19 48h19" fill="none" stroke="#111" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round"/><path d="M38 48 47 16l10 32M42 36h11" fill="none" stroke="#111" strokeWidth="4.4" strokeLinecap="round" strokeLinejoin="round"/></svg>
            <div><p className="text-[11px] font-semibold uppercase tracking-[0.2em]">ERYAWAN AGUNG</p><p className="mt-1 text-xs text-neutral-600">Interior Design &amp; Visualization</p></div>
          </div>
          <div className="shrink-0 border-l-2 border-neutral-800 pl-4 text-right text-[11px] leading-5"><p><span className="text-neutral-500">Proposal</span> <strong>EA-{new Date(draft.created_at).getFullYear()}-{String(draft.version).padStart(2, '0')}</strong></p><p><span className="text-neutral-500">Tanggal</span> {proposalDate}</p></div>
        </header>

        <section className="pb-3 pt-5">
          <div className="flex items-end gap-3"><div className="min-w-0 flex-1"><h1 className="text-3xl font-black leading-none tracking-tight sm:text-4xl">PROPOSAL</h1><p className="mt-1 text-2xl font-light leading-tight tracking-wide sm:text-3xl">DESAIN INTERIOR</p></div><span className="mb-1 rounded-sm bg-neutral-900 px-4 py-1.5 text-sm font-bold tracking-[0.3em] text-white">FINAL</span></div>
          <p className="mt-2 text-sm text-neutral-700">Proyek: {projectLabel}</p>
        </section>

        <div className="proposal-hero-image relative h-56 overflow-hidden bg-neutral-200 sm:h-72">
          {/* Published portfolio image when available; otherwise a temporary illustrative interior photo. */}
          <img src={heroImage} alt="Referensi visual interior dari portofolio Eryawan Agung" className="h-full w-full object-cover" />
          <div className="absolute bottom-0 left-0 bg-black/70 px-3 py-1.5 text-[9px] tracking-wide text-white">REFERENSI VISUAL PORTOFOLIO · BUKAN DOKUMEN DESAIN TEKNIS</div>
        </div>

        <section className="proposal-section grid gap-5 border-b border-neutral-300 py-5 sm:grid-cols-2 sm:gap-6">
          <div>
            <div className="mb-3 flex items-center gap-3"><span className="flex h-9 w-9 items-center justify-center rounded-full bg-neutral-100 text-lg">⌂</span><h2 className="text-sm font-extrabold">RINGKASAN PROYEK</h2></div>
            <dl className="space-y-2 text-sm">
              <div className="grid grid-cols-[100px_12px_1fr] gap-1"><dt>Luas Desain</dt><dd>:</dd><dd className="font-bold">{areaLabel || 'Sesuai kesepakatan'}</dd></div>
              <div className="grid grid-cols-[100px_12px_1fr] gap-1"><dt>Paket</dt><dd>:</dd><dd>{packageLabel}</dd></div>
              <div className="grid grid-cols-[100px_12px_1fr] gap-1"><dt>Total Biaya</dt><dd>:</dd><dd className="text-xl font-extrabold">{totalCost ? rupiah(totalCost) : 'Sesuai proposal'}</dd></div>
            </dl>
            <p className="mt-3 text-[10px] text-neutral-500">Disusun untuk: {clientDisplay}{clientLocation ? ` · ${clientLocation}` : ''}</p>
          </div>
          <div className="border-t border-neutral-300 pt-4 sm:border-l sm:border-t-0 sm:pl-5 sm:pt-0">
            <div className="mb-3 flex items-center gap-3"><span className="flex h-9 w-9 items-center justify-center rounded-full bg-neutral-100 text-lg">✓</span><div><h2 className="text-sm font-extrabold">RUANG LINGKUP PEKERJAAN DAN HASIL YANG DISEPAKATI</h2><p className="text-[10px] italic text-neutral-600">Hasil yang disepakati sesuai paket desain</p></div></div>
            <ul className="space-y-1.5 text-[11px] leading-snug">{scopeItems.map((item, index) => <li key={index} className="flex gap-2"><span className="mt-0.5 flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full bg-neutral-900 text-[8px] text-white">✓</span><span>{item}</span></li>)}</ul>
          </div>
        </section>

        <section className="proposal-section grid gap-5 py-5 sm:grid-cols-3 sm:gap-4">
          <div><h2 className="mb-2 text-xs font-extrabold">JADWAL PENGERJAAN</h2><p className="text-[11px] leading-relaxed text-neutral-700">{timeline}</p></div>
          <div className="border-t border-neutral-300 pt-4 sm:border-l sm:border-t-0 sm:pl-4 sm:pt-0"><h2 className="mb-2 text-xs font-extrabold">KETENTUAN PEMBAYARAN</h2>{totalCost > 0 ? <div className="space-y-1 text-[11px]"><div className="flex justify-between gap-2"><span>DP 50%</span><strong>{rupiah(totalCost * 0.5)}</strong></div><div className="flex justify-between gap-2"><span>Termin 2 · 30%</span><strong>{rupiah(totalCost * 0.3)}</strong></div><div className="flex justify-between gap-2"><span>Termin 3 · 20%</span><strong>{rupiah(totalCost * 0.2)}</strong></div></div> : <p className="text-[11px] text-neutral-700">50% DP · 30% progress · 20% sebelum penyerahan akhir, mengikuti nilai final yang disepakati.</p>}</div>
          <div className="border-t border-neutral-300 pt-4 sm:border-l sm:border-t-0 sm:pl-4 sm:pt-0"><p className="text-[11px] leading-relaxed">Terima kasih atas kepercayaan Anda untuk berkolaborasi bersama kami.</p><p className="mt-3 text-[11px]">Hormat kami,</p><div className="mt-3 h-8 border-b border-neutral-700" aria-label="Ruang tanda tangan" /><p className="mt-2 text-xs font-bold">Eryawan Agung</p><p className="text-[10px] italic text-neutral-600">Interior Design &amp; Visualization</p></div>
        </section>

        <footer className="border-t border-neutral-300 pt-3 text-[9px] tracking-[0.22em] text-neutral-600">DESIGN&nbsp; • &nbsp;VISUALIZE&nbsp; • &nbsp;REALIZE</footer>
        <details className="no-print mt-6 border-t border-dashed border-neutral-300 pt-4"><summary className="cursor-pointer text-xs text-neutral-500">Lihat isi proposal lengkap (referensi)</summary><div className="mt-3 text-sm"><ProposalDraftRenderer content={projectForRenderer} variant="pdf" /></div></details>
      </article>

      <section className="no-print sticky bottom-3 rounded-2xl border border-white/15 bg-[#111110]/95 p-4 text-white shadow-xl backdrop-blur">
        <p className="mb-3 text-sm text-white/75">{isFinal ? 'Periksa pratinjau, lalu pilih Print / Simpan PDF. Gunakan kertas A4 dan nonaktifkan headers/footers browser bila masih muncul.' : 'PDF resmi hanya tersedia setelah versi proposal ditetapkan sebagai Final.'}</p>
        <div className="flex flex-wrap gap-2"><button disabled={!isFinal} onClick={() => window.print()} className="rounded-full border border-[#D4AF37]/50 px-4 py-2 text-sm font-semibold text-[#D4AF37] disabled:cursor-not-allowed disabled:opacity-40">Print / Simpan PDF</button><button onClick={() => router.back()} className="rounded-full border border-white/20 px-4 py-2 text-sm">Kembali</button><Link href={`/admin/inquiries/${id}`} className="rounded-full border border-white/20 px-4 py-2 text-sm">Detail Inquiry</Link></div>
      </section>
    </div>
  );
}
