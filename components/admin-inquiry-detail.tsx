'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { createSupabaseBrowserClient } from '@/lib/supabase';
import type { ProjectInquiry, ProjectInquiryProposalDraft, ProjectInquiryProposalDraftStatus } from '@/lib/types';
import { ProposalDraftRenderer } from '@/components/proposal-draft-renderer';
import { downloadProposalText } from '@/lib/proposal-export';
import { servicePackages } from '@/lib/service-packages';

function buildDraftTitle(row: ProjectInquiry) {
  const parts = [row.jenis_kebutuhan, row.jenis_proyek, row.nama || row.perusahaan || ''].filter(Boolean);
  return parts.length ? `Draft Proposal Awal — ${parts.join(' — ')}`.slice(0, 180) : 'Draft Proposal Awal';
}

function buildDraftPreview(content: string) {
  return content
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/^[\-\d.\s]+/gm, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const statusLabel: Record<ProjectInquiry['status'], string> = {
  baru: 'Baru',
  ditinjau: 'Ditinjau',
  dihubungi: 'Dihubungi',
  selesai: 'Selesai',
  arsip: 'Arsip',
};

const proposalStatusLabel: Record<ProjectInquiryProposalDraftStatus, string> = {
  draft: 'Draft',
  final: 'Final',
  used: 'Digunakan',
  archived: 'Diarsipkan',
};

const fallbackText = 'Belum diisi';
const formatDate = (v: string) => new Date(v).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });

function getPackageLabel(packageId: string | null) {
  return servicePackages.find((item) => item.id === packageId)?.title || 'Belum dipilih';
}

function getSourceLabel(row: ProjectInquiry) {
  if (row.utm_source) {
    return [row.utm_source, row.utm_medium, row.utm_campaign].filter(Boolean).join(' / ');
  }
  return row.source === 'mulai_project' ? 'Website (tanpa UTM)' : row.source || fallbackText;
}
function sanitizeWhatsappNumber(value: string) {
  const digits = value.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  return digits;
}

function buildWhatsappUrl(number: string, message?: string) {
  return message ? `https://wa.me/${number}?text=${encodeURIComponent(message)}` : `https://wa.me/${number}`;
}

export default function AdminInquiryDetail({ id }: { id: string }) {
  const [row, setRow] = useState<ProjectInquiry | null>(null);
  const [history, setHistory] = useState<ProjectInquiryProposalDraft[]>([]);
  const [error, setError] = useState('');
  const [copyState, setCopyState] = useState('');
  const [updating, setUpdating] = useState(false);
  const [proposalDraft, setProposalDraft] = useState('');
  const [followUpMessage, setFollowUpMessage] = useState('');
  const [proposalError, setProposalError] = useState('');
  const [proposalLoading, setProposalLoading] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const authedFetch = useCallback(async (url: string, init?: RequestInit) => {
    const supabase = createSupabaseBrowserClient();
    const { data: { session } } = await supabase.auth.getSession();
    return fetch(url, { ...init, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token || ''}`, ...(init?.headers || {}) } });
  }, []);

  const load = useCallback(async () => {
    setError('');
    const [detailRes, draftsRes] = await Promise.all([authedFetch(`/api/project-inquiries/${id}`), authedFetch(`/api/project-inquiries/${id}/proposal-drafts`)]);
    const detailJson = await detailRes.json();
    const draftsJson = await draftsRes.json();
    if (!detailRes.ok) setError(detailJson.error || 'Gagal memuat detail inquiry.'); else setRow(detailJson.data);
    if (draftsRes.ok) setHistory((draftsJson.data || []) as ProjectInquiryProposalDraft[]);
  }, [authedFetch, id]);

  useEffect(() => { load(); }, [load]);

  const patch = async (status: ProjectInquiry['status']) => {
    setUpdating(true);
    const res = await authedFetch(`/api/project-inquiries/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
    if (!res.ok) {
      const json = await res.json();
      setError(json.error || 'Gagal memperbarui status inquiry.');
    }
    await load();
    setUpdating(false);
  };

  const copyText = async (text: string, message: string) => {
    if (!text) return;
    await navigator.clipboard.writeText(text);
    setCopyState(message);
    setTimeout(() => setCopyState(''), 2000);
  };

  const generateProposalDraft = async () => {
    setProposalLoading(true); setProposalError(''); setSaveMessage('');
    const res = await authedFetch(`/api/project-inquiries/${id}/proposal-draft`, { method: 'POST' }); const json = await res.json();
    if (!res.ok) { setProposalError(json.error || 'Draft proposal belum berhasil dibuat. Silakan coba lagi.'); setProposalLoading(false); return; }
    setProposalDraft(json.draft || ''); setFollowUpMessage(json.followUpMessage || ''); setProposalLoading(false);
  };

  const saveProposalDraft = async () => {
    if (!row || !proposalDraft) return;
    setSavingDraft(true); setSaveMessage('');
    const res = await authedFetch(`/api/project-inquiries/${id}/proposal-drafts`, { method: 'POST', body: JSON.stringify({ title: buildDraftTitle(row), draftContent: proposalDraft, followUpMessage, model: 'gpt-4o-mini' }) });
    if (!res.ok) {
      const json = await res.json().catch(() => null) as { code?: string; error?: string } | null;
      const code = json?.code;
      setSaveMessage(code ? `Draft proposal belum berhasil disimpan. Kode teknis: ${code}` : (json?.error || 'Draft proposal belum berhasil disimpan. Silakan coba lagi.'));
      setSavingDraft(false);
      return;
    }
    setSaveMessage('Draft proposal berhasil disimpan.'); await load(); setSavingDraft(false);
  };

  const updateDraftStatus = async (draftId: string, status: ProjectInquiryProposalDraftStatus) => {
    const res = await authedFetch(`/api/project-inquiries/${id}/proposal-drafts/${draftId}`, { method: 'PATCH', body: JSON.stringify({ status }) });
    if (!res.ok) { setError('Gagal memperbarui status draft proposal.'); return; }
    await load();
  };

  const sortedHistory = useMemo(() => [...history].sort((a, b) => {
    const w = (v: ProjectInquiryProposalDraftStatus) => v === 'archived' ? 2 : v === 'final' ? 0 : 1;
    const d = w(a.status) - w(b.status);
    return d !== 0 ? d : new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
  }), [history]);

  const nextAction = row?.status === 'baru' || row?.status === 'ditinjau'
    ? { label: 'Tandai Dihubungi', status: 'dihubungi' as const }
    : row?.status === 'dihubungi'
      ? { label: 'Tandai Selesai', status: 'selesai' as const }
      : row?.status === 'selesai'
        ? { label: 'Arsipkan', status: 'arsip' as const }
        : row?.status === 'arsip'
          ? { label: 'Kembalikan ke Baru', status: 'baru' as const }
          : null;

  if (!row && !error) return <p className="text-white/60">Memuat detail...</p>;
  if (error && !row) return <p className="rounded-xl border border-red-400/25 bg-red-500/10 p-3 text-sm text-red-200">{error}</p>;
  if (!row) return null;

  const whatsappDigits = row.whatsapp ? sanitizeWhatsappNumber(row.whatsapp) : '';
  const canMarkAsContacted = row.status === 'baru' || row.status === 'ditinjau';

  const openWhatsappFollowUp = (message: string) => {
    if (!whatsappDigits) {
      setCopyState('Nomor WhatsApp belum tersedia.');
      setTimeout(() => setCopyState(''), 2000);
      return;
    }
    window.open(buildWhatsappUrl(whatsappDigits, message), '_blank', 'noopener,noreferrer');
    setCopyState('WhatsApp dibuka. Periksa balasan lalu kirim secara manual.');
    setTimeout(() => setCopyState(''), 2500);
  };

  return <div className="space-y-6">
    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {[
        { label: 'Nama calon klien', value: row.nama || fallbackText },
        { label: 'Jenis kebutuhan', value: row.jenis_kebutuhan || fallbackText },
        { label: 'Jenis proyek', value: row.jenis_proyek || 'Tidak berlaku' },
        { label: 'Status inquiry', value: statusLabel[row.status] },
        { label: 'Tanggal masuk', value: formatDate(row.created_at) },
      ].map((item) => <article key={item.label} className="rounded-xl border border-white/10 bg-white/[0.02] p-4">
        <p className="text-[11px] uppercase tracking-[0.16em] text-white/50">{item.label}</p>
        <p className="mt-2 text-sm font-semibold text-white">{item.value}</p>
      </article>)}
    </section>

    <section className="rounded-2xl border border-white/10 bg-white/[0.015] p-5">
      <h2 className="text-base font-semibold text-[#F4F1EA]">Kontak Calon Klien</h2>
      <div className="mt-4 grid gap-3 md:grid-cols-2">
        <p className="text-sm text-white/75">Nama: <span className="text-white">{row.nama || fallbackText}</span></p>
        <p className="text-sm text-white/75">Perusahaan / Brand / Instansi: <span className="text-white">{row.perusahaan || fallbackText}</span></p>
        <p className="text-sm text-white/75">Email: <span className="text-white">{row.email || fallbackText}</span></p>
        <p className="text-sm text-white/75">WhatsApp: <span className="text-white">{row.whatsapp || fallbackText}</span></p>
      </div>
      <div className="mt-4 flex flex-wrap gap-2 text-xs">
        {row.email ? <button onClick={() => copyText(row.email || '', 'Email berhasil disalin.')} className="rounded-full border border-white/20 px-4 py-2">Salin Email</button> : null}
        {row.whatsapp ? <button onClick={() => copyText(row.whatsapp || '', 'Nomor WhatsApp berhasil disalin.')} className="rounded-full border border-white/20 px-4 py-2">Salin WhatsApp</button> : null}
        {whatsappDigits ? <a href={buildWhatsappUrl(whatsappDigits)} target="_blank" rel="noopener noreferrer" className="rounded-full border border-[#D4AF37]/45 px-4 py-2 text-[#D4AF37]">Buka WhatsApp</a> : null}
      </div>
    </section>

    <section className="rounded-2xl border border-white/10 bg-white/[0.015] p-5">
      <h2 className="text-base font-semibold text-[#F4F1EA]">Brief Project</h2>
      <div className="mt-4 grid gap-x-6 gap-y-3 text-sm md:grid-cols-2">
        {[
          ['Jenis kebutuhan', row.jenis_kebutuhan],
          ['Jenis proyek', row.jenis_proyek],
          ['Paket yang diminati', row.paket_id ? getPackageLabel(row.paket_id) : 'Belum dipilih'],
          ['Sumber promosi', getSourceLabel(row)],
          ['Medium promosi', row.utm_medium],
          ['Kampanye promosi', row.utm_campaign],
          ['Konten promosi', row.utm_content],
          ['Lokasi project', row.lokasi_project],
          ['Estimasi luas', row.estimasi_luas],
          ['Tahap project', row.tahap_project],
          ['Timeline', row.timeline],
          ['Range budget', row.budget_range],
          ['Status file', row.status_file],
          ['Kebutuhan utama', row.kebutuhan_utama],
        ].map(([label, value]) => <p key={label} className="text-white/75">{label}: <span className="text-white">{value || fallbackText}</span></p>)}
      </div>
    </section>

    <section className="rounded-2xl border border-white/10 bg-white/[0.015] p-5">
      <h2 className="text-base font-semibold text-[#F4F1EA]">Status Inquiry</h2>
      <p className="mt-2 text-sm text-white/70">Gunakan status untuk memantau tindak lanjut calon project.</p>
      <p className="mt-2 text-xs text-white/55">Setelah pesan follow-up dikirim manual melalui WhatsApp, tandai inquiry sebagai Dihubungi agar progress tercatat.</p>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <span className="rounded-full border border-[#D4AF37]/45 bg-[#D4AF37]/10 px-3 py-1 text-xs font-semibold text-[#D4AF37]">Status Saat Ini: {statusLabel[row.status]}</span>
        {nextAction ? <button disabled={updating} onClick={() => patch(nextAction.status)} className="rounded-full border border-white/20 px-4 py-2 text-xs disabled:opacity-50">{updating ? 'Memperbarui status...' : nextAction.label}</button> : null}
      </div>
    </section>

    <section className="space-y-4 rounded-2xl border border-[#D4AF37]/30 bg-[#D4AF37]/[0.04] p-5">
      <h2 className="text-base font-semibold text-[#F4F1EA]">Balasan WhatsApp &amp; Draft Proposal AI</h2>
      <p className="text-sm text-white/70">AI menyiapkan balasan WhatsApp yang singkat untuk calon klien dan draft proposal terpisah untuk Anda tinjau bila diperlukan.</p>
      <button onClick={generateProposalDraft} disabled={proposalLoading} className="rounded-full border border-[#D4AF37]/45 px-4 py-2 text-xs text-[#D4AF37]">{proposalLoading ? 'Menyusun balasan dan proposal...' : proposalDraft ? 'Generate Ulang' : 'Generate Balasan & Proposal'}</button>
      {proposalError ? <p className="text-sm text-red-200">{proposalError}</p> : null}
      {followUpMessage ? <div className="space-y-3 rounded-xl border border-[#D4AF37]/25 bg-black/20 p-4">
        <div>
          <h3 className="text-sm font-semibold text-[#F4F1EA]">Balasan WhatsApp</h3>
          <p className="mt-1 text-xs text-white/60">Versi singkat untuk calon klien. Tinjau terlebih dahulu sebelum dikirim.</p>
        </div>
        <div className="whitespace-pre-wrap rounded-xl border border-white/15 bg-black/20 p-4 font-sans text-sm leading-relaxed text-white/85">{followUpMessage}</div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => copyText(followUpMessage, 'Balasan WhatsApp berhasil disalin.')} className="rounded-full border border-white/20 px-4 py-2 text-xs">Salin Balasan WhatsApp</button>
          {whatsappDigits ? <button onClick={() => openWhatsappFollowUp(followUpMessage)} className="rounded-full border border-[#D4AF37]/45 px-4 py-2 text-xs text-[#D4AF37]">Buka WhatsApp dengan Balasan</button> : <span className="rounded-full border border-white/15 px-4 py-2 text-xs text-white/60">Nomor WhatsApp belum tersedia.</span>}
          {canMarkAsContacted ? <button onClick={() => patch('dihubungi')} disabled={updating} className="rounded-full border border-white/20 px-4 py-2 text-xs disabled:opacity-50">{updating ? 'Memperbarui status...' : 'Tandai Inquiry Dihubungi'}</button> : null}
        </div>
      </div> : null}
      {proposalDraft ? <div className="space-y-3 rounded-xl border border-white/15 bg-black/20 p-4">
        <div>
          <h3 className="text-sm font-semibold text-[#F4F1EA]">Draft Proposal Awal</h3>
          <p className="mt-1 text-xs text-white/60">Tinjau isi proposal sebelum digunakan.</p>
        </div>
        <label htmlFor="proposal-draft-editor" className="block text-sm font-medium text-white">Edit isi proposal</label>
        <p className="text-xs leading-relaxed text-white/60">Anda dapat memperbarui luas terukur, paket, harga, lingkup pekerjaan, atau jadwal langsung di sini. Perubahan belum tersimpan sampai Anda menekan “Simpan Draft Proposal”. Menyimpan akan membuat versi baru dan mempertahankan versi sebelumnya.</p>
        <textarea
          id="proposal-draft-editor"
          value={proposalDraft}
          onChange={(event) => { setProposalDraft(event.target.value); setSaveMessage(''); }}
          rows={18}
          maxLength={12000}
          spellCheck
          className="min-h-[360px] w-full rounded-xl border border-white/15 bg-black/30 p-4 text-sm leading-relaxed text-white outline-none focus:border-[#D4AF37]/60 focus:ring-1 focus:ring-[#D4AF37]/30"
          aria-label="Isi proposal yang dapat diedit"
        />
        <p className="text-xs text-white/50">{proposalDraft.length.toLocaleString('id-ID')} / 12.000 karakter</p>
        <div className="rounded-xl border border-white/10 bg-black/15 p-3">
          <p className="mb-2 text-xs font-medium text-white/70">Pratinjau proposal</p>
          <ProposalDraftRenderer content={proposalDraft} />
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => copyText(proposalDraft, 'Draft berhasil disalin.')} className="rounded-full border border-white/20 px-4 py-2 text-xs">Salin Draft Proposal</button>
          <button onClick={saveProposalDraft} disabled={savingDraft} className="rounded-full border border-[#D4AF37]/45 px-4 py-2 text-xs text-[#D4AF37]">{savingDraft ? 'Menyimpan draft...' : 'Simpan Draft Proposal'}</button>
        </div>
      </div> : null}
      {saveMessage ? <p className={`text-sm ${saveMessage.includes('berhasil') ? 'text-emerald-300' : 'text-red-200'}`}>{saveMessage}</p> : null}
    </section>

    <section className="space-y-4 rounded-2xl border border-white/10 bg-white/[0.015] p-5">
      <h2 className="text-base font-semibold text-[#F4F1EA]">Riwayat Proposal</h2>
      <p className="text-sm text-white/70">Semua versi proposal, termasuk Draft, Final, Digunakan, dan versi yang diarsipkan.</p>
      {sortedHistory.length === 0 ? <p className="text-sm text-white/60">Belum ada draft proposal tersimpan.</p> : sortedHistory.map((draft) => <div key={draft.id} className={`rounded-xl border p-4 ${draft.status === 'archived' ? 'border-white/10 bg-black/15 opacity-65' : 'border-white/20 bg-black/10'}`}><div className="flex flex-wrap items-center gap-2 text-sm"><span className="font-semibold text-white">{draft.title}</span><span className="text-white/65">Versi {draft.version}</span><span className={`rounded-full border px-2 py-0.5 text-xs ${draft.status === 'final' ? 'border-emerald-400/40 text-emerald-300' : 'border-[#D4AF37]/45 text-[#D4AF37]'}`}>{proposalStatusLabel[draft.status]}</span></div><p className="mt-1 text-xs text-white/60">{formatDate(draft.created_at)}{draft.created_by ? ` • ${draft.created_by}` : ''}</p><p className="mt-2 text-sm text-white/80">{buildDraftPreview(draft.draft_content).slice(0, 180)}...</p>{draft.status === 'used' ? <p className="mt-2 text-xs text-[#D4AF37]">Draft ini ditandai sebagai draft yang digunakan untuk follow-up.</p> : null}<div className="mt-3 flex flex-wrap gap-2 text-xs"><Link href={`/admin/inquiries/${id}/proposal-drafts/${draft.id}/export`} className="rounded-full border border-[#D4AF37]/45 px-3 py-1 text-[#D4AF37]">Buka Halaman Proposal</Link><button onClick={() => downloadProposalText(row, draft)} className="rounded-full border border-white/20 px-3 py-1">Download Teks</button><button onClick={() => setExpandedId(expandedId === draft.id ? null : draft.id)} className="rounded-full border border-white/20 px-3 py-1">{expandedId === draft.id ? 'Tutup Draft' : 'Lihat Draft'}</button><button onClick={() => copyText(draft.draft_content, 'Draft berhasil disalin.')} className="rounded-full border border-white/20 px-3 py-1">Salin Draft</button>{draft.follow_up_message ? <button onClick={() => copyText(draft.follow_up_message || '', 'Balasan WhatsApp berhasil disalin.')} className="rounded-full border border-white/20 px-3 py-1">Salin Balasan WhatsApp</button> : null}{draft.follow_up_message && whatsappDigits ? <button onClick={() => openWhatsappFollowUp(draft.follow_up_message || '')} className="rounded-full border border-[#D4AF37]/45 px-3 py-1 text-[#D4AF37]">Buka WhatsApp dengan Balasan</button> : null}{draft.follow_up_message && !whatsappDigits ? <span className="rounded-full border border-white/15 px-3 py-1 text-white/60">Nomor WhatsApp belum tersedia.</span> : null}{canMarkAsContacted && draft.follow_up_message ? <button onClick={() => patch('dihubungi')} disabled={updating} className="rounded-full border border-white/20 px-3 py-1 disabled:opacity-50">{updating ? 'Memperbarui status...' : 'Tandai Inquiry Dihubungi'}</button> : null}{draft.status === 'draft' ? <button onClick={() => updateDraftStatus(draft.id, 'final')} className="rounded-full border border-emerald-400/40 px-3 py-1 text-emerald-300">Tandai Final</button> : null}{draft.status === 'final' ? <span className="rounded-full border border-emerald-400/40 px-3 py-1 text-emerald-300">Proposal Final</span> : null}{draft.status !== 'used' && draft.status !== 'archived' ? <button onClick={() => updateDraftStatus(draft.id, 'used')} className="rounded-full border border-white/20 px-3 py-1">Tandai Digunakan</button> : null}{draft.status !== 'archived' ? <button onClick={() => updateDraftStatus(draft.id, 'archived')} className="rounded-full border border-white/20 px-3 py-1">Arsipkan Draft</button> : <button onClick={() => updateDraftStatus(draft.id, 'draft')} className="rounded-full border border-white/20 px-3 py-1">Kembalikan ke Draft</button>}</div>{expandedId === draft.id ? <div className="mt-3 space-y-2 rounded-lg border border-white/10 bg-black/20 p-3"><ProposalDraftRenderer content={draft.draft_content} />{draft.follow_up_message ? <div className="whitespace-pre-wrap rounded-lg border border-white/10 bg-black/30 p-3 font-sans text-xs leading-relaxed text-white/75">{draft.follow_up_message}</div> : null}</div> : null}</div>)}
    </section>

    {error ? <p className="rounded-xl border border-red-400/25 bg-red-500/10 p-3 text-sm text-red-200">{error}</p> : null}
    {copyState ? <p className="text-xs text-emerald-300">{copyState}</p> : null}
  </div>;
}
