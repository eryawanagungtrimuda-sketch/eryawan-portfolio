'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { createSupabaseBrowserClient } from '@/lib/supabase';

type Stage = 'dp' | 'progress' | 'final';
type InvoiceStatus = 'draft' | 'waiting_approval' | 'approved' | 'sent' | 'cancelled';
type ReminderChannel = 'whatsapp' | 'email';
type ReminderStatus = 'draft' | 'waiting_approval' | 'approved' | 'sent' | 'archived';

type InvoiceSettings = {
  id: number;
  billing_name: string | null;
  billing_contact: string | null;
  billing_address: string | null;
  qris_image_path: string | null;
  tax_note: string;
};

type BillingProfile = {
  id: string;
  inquiry_id: string;
  agreed_total_fee: number;
  agreed_area_m2: number | null;
  agreed_package: string | null;
  agreed_scope: string | null;
  agreed_schedule: string | null;
  client_approval_reference: string | null;
  agreement_confirmed_at: string | null;
  agreement_confirmed_by: string | null;
  created_at: string;
  updated_at: string;
};

type InvoicePayment = {
  id: string;
  amount: number;
  paid_at: string;
  payment_method: string;
  reference: string | null;
  notes: string | null;
  verified_by: string;
  verified_at: string;
};

type InvoiceReminder = {
  id: string;
  channel: ReminderChannel;
  reminder_type: 'h_minus_1' | 'due_today' | 'overdue';
  status: ReminderStatus;
  subject: string | null;
  message_body: string;
  created_at: string;
};

type InvoiceRecord = {
  id: string;
  invoice_number: string;
  installment_stage: Stage;
  installment_percentage: number;
  total_project_fee: number;
  amount_due: number;
  issue_date: string;
  due_date: string;
  invoice_status: InvoiceStatus;
  payment_status: 'unpaid' | 'partial' | 'paid';
  display_payment_status: 'unpaid' | 'partial' | 'paid' | 'overdue';
  sent_channel: string | null;
  client_name_snapshot: string;
  client_email_snapshot: string | null;
  client_whatsapp_snapshot: string | null;
  project_label_snapshot: string;
  billing_name_snapshot: string | null;
  billing_contact_snapshot: string | null;
  billing_address_snapshot: string | null;
  qris_image_path_snapshot: string | null;
  tax_note_snapshot: string;
  payments: InvoicePayment[];
  reminders: InvoiceReminder[];
};

type InquiryRecord = {
  id: string;
  nama: string;
  email: string | null;
  whatsapp: string | null;
  jenis_kebutuhan: string;
  jenis_proyek: string | null;
};

const stages: Array<{ value: Stage; label: string; percentage: number; description: string }> = [
  { value: 'dp', label: 'DP awal', percentage: 50, description: 'Sebelum pekerjaan dimulai' },
  { value: 'progress', label: 'Termin progres', percentage: 30, description: 'Saat presentasi progres desain' },
  { value: 'final', label: 'Termin final', percentage: 20, description: 'Sebelum hasil final diserahkan' },
];

const reminderTypes = [
  { value: 'h_minus_1', label: 'H-1 sebelum jatuh tempo' },
  { value: 'due_today', label: 'Tanggal jatuh tempo' },
  { value: 'overdue', label: 'Setelah terlambat' },
] as const;

function formatRupiah(value: number) {
  return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(value);
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(value + 'T00:00:00Z'));
}

function localDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return year + '-' + month + '-' + day;
}

function addCalendarDays(value: string, days: number) {
  const date = new Date(value + 'T12:00:00');
  date.setDate(date.getDate() + days);
  return localDateString(date);
}

function stageTitle(stage: Stage) {
  return stages.find((item) => item.value === stage)?.label || 'Termin pembayaran';
}

function stageAmount(total: number, stage: Stage) {
  const dp = Math.round(total * 0.5);
  const progress = Math.round(total * 0.3);
  if (stage === 'dp') return dp;
  if (stage === 'progress') return progress;
  return total - dp - progress;
}

function invoiceStatusTitle(status: InvoiceStatus) {
  const labels: Record<InvoiceStatus, string> = {
    draft: 'Draf',
    waiting_approval: 'Menunggu persetujuan',
    approved: 'Disetujui',
    sent: 'Terkirim',
    cancelled: 'Dibatalkan',
  };
  return labels[status];
}

function paymentStatusTitle(status: InvoiceRecord['display_payment_status']) {
  const labels = { unpaid: 'Belum dibayar', partial: 'Dibayar sebagian', paid: 'Lunas', overdue: 'Terlambat' };
  return labels[status];
}

function reminderStatusTitle(status: ReminderStatus) {
  const labels: Record<ReminderStatus, string> = {
    draft: 'Draf',
    waiting_approval: 'Menunggu persetujuan',
    approved: 'Disetujui',
    sent: 'Terkirim',
    archived: 'Arsip',
  };
  return labels[status];
}

function cleanProposalText(value: string) {
  return value.replace(/\*\*/g, '').replace(/^#+\s*/, '').replace(/^[-*•]\s*/, '').trim();
}

function proposalSection(content: string, headingPattern: RegExp) {
  const lines = content.split(/\r?\n/);
  const start = lines.findIndex((line) => headingPattern.test(cleanProposalText(line)));
  if (start < 0) return '';
  const sectionLines: string[] = [];
  for (const line of lines.slice(start + 1)) {
    const raw = line.trim();
    const cleaned = cleanProposalText(line);
    if (/^#{1,3}\s/.test(raw) || /^\*\*[^*]+\*\*:?$/.test(raw)) break;
    if (/^(kebutuhan proyek|rekomendasi paket|ruang lingkup pekerjaan|lingkup pekerjaan|estimasi biaya|jadwal pengerjaan|jadwal|langkah berikutnya)\b\s*:?\s*/i.test(cleaned)) break;
    sectionLines.push(cleaned);
  }
  return sectionLines.join('\n').trim();
}

function parseFinalProposal(content: string) {
  const cleanContent = content.replace(/\r/g, '');
  const areaMatch =
    cleanContent.match(/luas(?:\s+(?:desain|proyek))?(?:\s+final)?\s*(?:(?:adalah|sekitar|antara)\s*)?[:—-]?\s*([0-9]+(?:[.,][0-9]+)?)\s*(?:m²|m2|meter persegi)/i) ||
    cleanContent.match(/(?:^|[\n:]\s*)([0-9]+(?:[.,][0-9]+)?)\s*m²\s*[×x]/i);
  const packageLine = cleanContent.match(/(?:rekomendasi paket|paket desain(?: yang disepakati)?|paket)\s*:?\s*(?:\*\*)?([^\n]+)/i)?.[1] || '';
  const packageLabel = packageLine.split(/\s*,\s*(?=(?:cocok|sesuai|dengan|karena|untuk kebutuhan|rekomendasi))/i)[0].replace(/[.;]+$/, '').trim();
  const scopeText = proposalSection(cleanContent, /^(?:#+\s*)?(?:ruang lingkup pekerjaan(?: dan hasil yang disepakati)?|lingkup pekerjaan(?: dan hasil)?)(?:\s*:)?$/i);
  const scheduleMatch = cleanContent.match(/(?:jadwal pengerjaan|target waktu pengerjaan|jadwal)\s*:\s*([^\n]+)/i);
  const scheduleLine = scheduleMatch?.[1] || '';
  const schedule = scheduleLine
    .replace(/\s*target waktu pengerjaan\s*(?:adalah|:)?\s*/i, ' · Target waktu: ')
    .replace(/[.;]+$/, '')
    .trim();
  const costSection = proposalSection(cleanContent, /^(?:#+\s*)?estimasi biaya\s*:?\s*$/i);
  const costSource = costSection || cleanContent;
  const labeledTotal =
    costSource.match(/(?:estimasi\s+biaya\s+total|total\s+estimasi\s+biaya|estimasi\s+total(?:\s+biaya)?|total\s+biaya(?:\s+proyek)?|biaya\s+total)\s*(?:(?:adalah|sebesar|:|=)\s*)?Rp\s*([0-9][0-9.]*(?:,[0-9]+)?)(?!\s*(?:[-–]|s\.d\.?))/i) ||
    cleanContent.match(/(?:estimasi\s+biaya\s+total|total\s+estimasi\s+biaya|estimasi\s+total(?:\s+biaya)?|total\s+biaya(?:\s+proyek)?|biaya\s+total)\s*(?:(?:adalah|sebesar|:|=)\s*)?Rp\s*([0-9][0-9.]*(?:,[0-9]+)?)(?!\s*(?:[-–]|s\.d\.?))/i);
  const equationTotal = !labeledTotal ? costSource.match(/=\s*Rp\s*([0-9][0-9.]*(?:,[0-9]+)?)(?!\s*(?:[-–]|s\.d\.?))/i) : null;
  const rawTotal = labeledTotal?.[1] || equationTotal?.[1] || '';
  let totalFee = '';
  if (rawTotal) {
    const parsed = Number(rawTotal.replace(/[.,]/g, ''));
    if (Number.isSafeInteger(parsed) && parsed >= 100) totalFee = String(parsed);
  }
  const scopeLines = scopeText
    .split(/\n/)
    .map((line) => cleanProposalText(line))
    .filter(Boolean)
    .filter((line) => !/^(estimasi biaya|jadwal pengerjaan|target waktu pengerjaan|langkah berikutnya)\s*:/i.test(line));
  const scope = scopeLines
    .map((line) => /^\d+\.\s/.test(line) ? line.replace(/^\d+\.\s*/, '• ') : line)
    .join('\n')
    .slice(0, 4000);
  return {
    area: areaMatch?.[1]?.replace(',', '.') || '',
    package: packageLabel,
    scope,
    schedule,
    totalFee,
  };
}

function cleanWhatsappNumber(value: string) {
  const digits = value.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) return '62' + digits.slice(1);
  return digits;
}

export default function AdminInvoiceWorkspace({ inquiryId }: { inquiryId: string }) {
  const [inquiry, setInquiry] = useState<InquiryRecord | null>(null);
  const [profile, setProfile] = useState<BillingProfile | null>(null);
  const [settings, setSettings] = useState<InvoiceSettings | null>(null);
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [totalFeeInput, setTotalFeeInput] = useState('');
  const [agreedAreaInput, setAgreedAreaInput] = useState('');
  const [agreedPackageInput, setAgreedPackageInput] = useState('');
  const [agreedScopeInput, setAgreedScopeInput] = useState('');
  const [agreedScheduleInput, setAgreedScheduleInput] = useState('');
  const [approvalReferenceInput, setApprovalReferenceInput] = useState('');
  const [agreementConfirmed, setAgreementConfirmed] = useState(false);
  const [stage, setStage] = useState<Stage>('dp');
  const [issueDate, setIssueDate] = useState(localDateString());
  const [dueDate, setDueDate] = useState(addCalendarDays(localDateString(), 3));
  const [reminderChannel, setReminderChannel] = useState<ReminderChannel>('whatsapp');
  const [reminderType, setReminderType] = useState<(typeof reminderTypes)[number]['value']>('due_today');
  const [paymentInvoiceId, setPaymentInvoiceId] = useState<string | null>(null);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentDate, setPaymentDate] = useState(localDateString());
  const [paymentReference, setPaymentReference] = useState('');
  const [paymentNotes, setPaymentNotes] = useState('');
  const [reminderEdits, setReminderEdits] = useState<Record<string, { subject: string; message_body: string }>>({});
  const [printInvoiceId, setPrintInvoiceId] = useState<string | null>(null);
  const [printQrisFailed, setPrintQrisFailed] = useState(false);
  const [printReceiptPaymentId, setPrintReceiptPaymentId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const authedFetch = useCallback(async (url: string, init?: RequestInit) => {
    const supabase = createSupabaseBrowserClient();
    const { data: { session } } = await supabase.auth.getSession();
    return fetch(url, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + (session?.access_token || ''),
        ...(init?.headers || {}),
      },
    });
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const results = await Promise.all([
        authedFetch('/api/project-inquiries/' + inquiryId + '/invoices'),
        authedFetch('/api/admin/invoice-settings'),
      ]);
      const invoiceJson = await results[0].json();
      const settingsJson = await results[1].json();

      if (!results[0].ok) {
        setError(invoiceJson.error || 'Gagal memuat data invoice.');
      } else {
        setInquiry(invoiceJson.inquiry || null);
        setProfile(invoiceJson.profile || null);
        setInvoices((invoiceJson.invoices || []) as InvoiceRecord[]);
        setTotalFeeInput(invoiceJson.profile ? String(invoiceJson.profile.agreed_total_fee) : '');
        setAgreedAreaInput(invoiceJson.profile?.agreed_area_m2 == null ? '' : String(invoiceJson.profile.agreed_area_m2));
        setAgreedPackageInput(invoiceJson.profile?.agreed_package || '');
        setAgreedScopeInput(invoiceJson.profile?.agreed_scope || '');
        setAgreedScheduleInput(invoiceJson.profile?.agreed_schedule || '');
        setApprovalReferenceInput(invoiceJson.profile?.client_approval_reference || '');
        setAgreementConfirmed(Boolean(invoiceJson.profile?.agreement_confirmed_at));
      }

      if (!results[1].ok) {
        setError((current) => current || settingsJson.error || 'Gagal memuat pengaturan invoice.');
      } else {
        setSettings(settingsJson.data as InvoiceSettings);
      }
    } catch {
      setError('Koneksi belum berhasil. Muat ulang Panel Inquiry lalu coba lagi.');
    } finally {
      setLoading(false);
    }
  }, [authedFetch, inquiryId]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!printInvoiceId && !printReceiptPaymentId) return;
    let cancelled = false;
    const onAfterPrint = () => {
      setPrintInvoiceId(null);
      setPrintReceiptPaymentId(null);
    };
    window.addEventListener('afterprint', onAfterPrint);

    const printWhenImagesReady = async () => {
      const rootId = printInvoiceId ? 'invoice-print-root' : 'receipt-print-root';
      const root = document.getElementById(rootId);
      const images = Array.from(root?.querySelectorAll('img') || []);
      await Promise.all(images.map(async (image) => {
        if (!image.complete) {
          await new Promise<void>((resolve) => {
            let finished = false;
            const finish = () => {
              if (finished) return;
              finished = true;
              image.removeEventListener('load', finish);
              image.removeEventListener('error', finish);
              window.clearTimeout(timeout);
              resolve();
            };
            const timeout = window.setTimeout(finish, 8000);
            image.addEventListener('load', finish, { once: true });
            image.addEventListener('error', finish, { once: true });
            if (image.complete) finish();
          });
        }
        if (image.complete && image.naturalWidth > 0 && typeof image.decode === 'function') {
          try { await image.decode(); } catch { /* Keep the print flow available if an image cannot decode. */ }
        }
      }));
      await new Promise<void>((resolve) => window.requestAnimationFrame(() => window.requestAnimationFrame(() => resolve())));
      if (!cancelled) window.print();
    };

    void printWhenImagesReady();
    return () => {
      cancelled = true;
      window.removeEventListener('afterprint', onAfterPrint);
    };
  }, [printInvoiceId, printReceiptPaymentId]);

  const getQrisUrl = useCallback((path: string | null | undefined) => {
    if (!path) return '';
    try {
      return createSupabaseBrowserClient().storage.from('invoice-assets').getPublicUrl(path).data.publicUrl;
    } catch {
      return '';
    }
  }, []);

  const activeStages = useMemo(
    () => invoices.filter((invoice) => invoice.invoice_status !== 'cancelled').map((invoice) => invoice.installment_stage),
    [invoices],
  );

  const agreementReady = Boolean(
    profile?.agreement_confirmed_at &&
    profile.agreement_confirmed_by &&
    Number(profile.agreed_area_m2) > 0 &&
    profile.agreed_package?.trim() &&
    profile.agreed_scope?.trim() &&
    profile.agreed_schedule?.trim() &&
    profile.client_approval_reference?.trim()
  );

  const printInvoice = useMemo(
    () => invoices.find((invoice) => invoice.id === printInvoiceId) || null,
    [invoices, printInvoiceId],
  );

  const printReceipt = useMemo(() => {
    if (!printReceiptPaymentId) return null;
    for (const invoice of invoices) {
      const payment = invoice.payments.find((item) => item.id === printReceiptPaymentId);
      if (payment) return { invoice, payment };
    }
    return null;
  }, [invoices, printReceiptPaymentId]);

  const importFinalProposal = async () => {
    setBusy('import-proposal');
    setError('');
    setNotice('');
    try {
      const response = await authedFetch('/api/project-inquiries/' + inquiryId + '/proposal-drafts');
      const json = await response.json();
      if (!response.ok) {
        setError(json.error || 'Proposal Final belum berhasil dimuat.');
        return;
      }
      const drafts = Array.isArray(json.data) ? json.data as Array<{ status: string; version: number; draft_content: string; title?: string }> : [];
      const finalDraft = drafts.filter((item) => item.status === 'final').sort((a, b) => b.version - a.version)[0];
      if (!finalDraft) {
        setError('Belum ada Proposal Final untuk inquiry ini. Tetapkan salah satu versi proposal menjadi Final terlebih dahulu.');
        return;
      }

      const parsed = parseFinalProposal(finalDraft.draft_content || '');
      if (!parsed.area && !parsed.package && !parsed.scope && !parsed.schedule && !parsed.totalFee) {
        setError('Data Proposal Final belum dapat dibaca otomatis. Periksa struktur isi proposal atau isi kesepakatan secara manual.');
        return;
      }
      if (parsed.area) setAgreedAreaInput(parsed.area);
      if (parsed.package) setAgreedPackageInput(parsed.package);
      if (parsed.scope) setAgreedScopeInput(parsed.scope);
      if (parsed.schedule) setAgreedScheduleInput(parsed.schedule);
      if (parsed.totalFee) setTotalFeeInput(parsed.totalFee);
      setAgreementConfirmed(false);

      const missing: string[] = [];
      if (!parsed.area) missing.push('luas desain');
      if (!parsed.package) missing.push('paket');
      if (!parsed.scope) missing.push('lingkup pekerjaan');
      if (!parsed.schedule) missing.push('jadwal');
      if (!parsed.totalFee) missing.push('total biaya');
      setNotice('Data diambil dari Proposal Final versi ' + finalDraft.version +
        (missing.length ? '. Mohon lengkapi/periksa manual: ' + missing.join(', ') + '.' : '. Periksa semua isian sebelum menyimpan kesepakatan.'));
    } catch {
      setError('Gagal mengambil Proposal Final. Silakan coba lagi.');
    } finally {
      setBusy('');
    }
  };

  const saveProfile = async () => {
    const total = Number(totalFeeInput);
    if (!Number.isSafeInteger(total) || total < 100) {
      setError('Masukkan total biaya proyek minimal Rp100, dalam rupiah tanpa titik atau koma.');
      return;
    }
    setBusy('profile');
    setError('');
    setNotice('');
    try {
      const response = await authedFetch('/api/project-inquiries/' + inquiryId + '/invoices', {
        method: 'PATCH',
        body: JSON.stringify({
          agreedTotalFee: total,
          agreedAreaM2: agreedAreaInput,
          agreedPackage: agreedPackageInput,
          agreedScope: agreedScopeInput,
          agreedSchedule: agreedScheduleInput,
          clientApprovalReference: approvalReferenceInput,
          agreementConfirmed,
        }),
      });
      const json = await response.json();
      if (!response.ok) {
        setError(json.error || 'Gagal menyimpan total biaya proyek.');
      } else {
        setProfile(json.profile as BillingProfile);
        setNotice('Total biaya proyek tersimpan.');
        await load();
      }
    } catch {
      setError('Total biaya proyek belum berhasil disimpan.');
    } finally {
      setBusy('');
    }
  };

  const createInvoice = async () => {
    setBusy('create-invoice');
    setError('');
    setNotice('');
    try {
      const response = await authedFetch('/api/project-inquiries/' + inquiryId + '/invoices', {
        method: 'POST',
        body: JSON.stringify({ stage, issueDate, dueDate }),
      });
      const json = await response.json();
      if (!response.ok) {
        setError(json.error || 'Gagal membuat draf invoice.');
      } else {
        setNotice('Draf invoice ' + json.data.invoice_number + ' berhasil dibuat. Invoice belum dikirim.');
        await load();
      }
    } catch {
      setError('Draf invoice belum berhasil dibuat.');
    } finally {
      setBusy('');
    }
  };

  const invoiceAction = async (invoice: InvoiceRecord, action: string, payload: Record<string, unknown> = {}) => {
    setBusy(invoice.id);
    setError('');
    setNotice('');
    try {
      const response = await authedFetch('/api/project-invoices/' + invoice.id, {
        method: 'PATCH',
        body: JSON.stringify({ action, ...payload }),
      });
      const json = await response.json();
      if (!response.ok) {
        setError(json.error || 'Tindakan invoice belum berhasil.');
        return;
      }
      setNotice(action === 'record_payment' ? 'Pembayaran dicatat dan diverifikasi secara manual.' : 'Status invoice diperbarui.');
      await load();
    } catch {
      setError('Tindakan invoice belum berhasil.');
    } finally {
      setBusy('');
    }
  };

  const createReminder = async (invoice: InvoiceRecord) => {
    setBusy('reminder-' + invoice.id);
    setError('');
    setNotice('');
    try {
      const response = await authedFetch('/api/project-invoices/' + invoice.id + '/reminders', {
        method: 'POST',
        body: JSON.stringify({ channel: reminderChannel, reminderType }),
      });
      const json = await response.json();
      if (!response.ok) {
        setError(json.error || 'Draf pengingat belum berhasil dibuat.');
      } else {
        setNotice('Draf pengingat dibuat dan belum dikirim.');
        await load();
      }
    } catch {
      setError('Draf pengingat belum berhasil dibuat.');
    } finally {
      setBusy('');
    }
  };

  const reminderAction = async (
    reminder: InvoiceReminder,
    action: string,
    payload: Record<string, unknown> = {},
  ) => {
    setBusy(reminder.id);
    setError('');
    setNotice('');
    try {
      const response = await authedFetch('/api/project-invoice-reminders/' + reminder.id, {
        method: 'PATCH',
        body: JSON.stringify({ action, ...payload }),
      });
      const json = await response.json();
      if (!response.ok) {
        setError(json.error || 'Tindakan pengingat belum berhasil.');
      } else {
        setNotice('Status draf pengingat diperbarui.');
        await load();
      }
    } catch {
      setError('Tindakan pengingat belum berhasil.');
    } finally {
      setBusy('');
    }
  };

  const openInvoiceChannel = (invoice: InvoiceRecord, channel: ReminderChannel) => {
    if (invoice.invoice_status !== 'approved') {
      setError('Invoice harus disetujui sebelum disiapkan untuk pengiriman.');
      return;
    }
    const message = 'Halo ' + invoice.client_name_snapshot + ', berikut invoice ' + invoice.invoice_number + ' untuk ' +
      stageTitle(invoice.installment_stage) + ' sebesar ' + formatRupiah(Number(invoice.amount_due)) +
      ', dengan jatuh tempo ' + formatDate(invoice.due_date) + '. Saya lampirkan file PDF invoice. Terima kasih.';
    if (channel === 'whatsapp') {
      const number = cleanWhatsappNumber(invoice.client_whatsapp_snapshot || '');
      if (!number) {
        setError('Nomor WhatsApp klien belum tersedia.');
        return;
      }
      window.open('https://wa.me/' + number + '?text=' + encodeURIComponent(message), '_blank', 'noopener,noreferrer');
      return;
    }
    const email = invoice.client_email_snapshot || '';
    if (!email) {
      setError('Email klien belum tersedia.');
      return;
    }
    const subject = 'Invoice ' + invoice.invoice_number + ' — Eryawan Agung';
    window.location.href = 'mailto:' + email + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(message);
  };

  const openReminderChannel = (invoice: InvoiceRecord, reminder: InvoiceReminder) => {
    if (reminder.status !== 'approved') {
      setError('Draf pengingat harus disetujui sebelum dibuka untuk pengiriman.');
      return;
    }
    if (reminder.channel === 'whatsapp') {
      const number = cleanWhatsappNumber(invoice.client_whatsapp_snapshot || '');
      if (!number) {
        setError('Nomor WhatsApp klien belum tersedia.');
        return;
      }
      window.open('https://wa.me/' + number + '?text=' + encodeURIComponent(reminder.message_body), '_blank', 'noopener,noreferrer');
      return;
    }
    const email = invoice.client_email_snapshot || '';
    if (!email) {
      setError('Email klien belum tersedia.');
      return;
    }
    window.location.href = 'mailto:' + email + '?subject=' + encodeURIComponent(reminder.subject || 'Pengingat pembayaran') +
      '&body=' + encodeURIComponent(reminder.message_body);
  };

  if (loading) {
    return <section className="rounded-2xl border border-white/10 bg-white/[0.02] p-6 text-sm text-white/60">Memuat workspace invoice dan pembayaran…</section>;
  }

  return (
    <section className="space-y-6 rounded-2xl border border-[#D4AF37]/25 bg-white/[0.015] p-4 md:p-6">
      <header className="border-b border-white/10 pb-5">
        <p className="font-mono text-[10px] font-bold uppercase tracking-[0.24em] text-[#D4AF37]">Workspace Admin</p>
        <h2 className="mt-2 text-2xl font-semibold text-white">Invoice & Pengingat Termin Pembayaran</h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-white/60">
          Draf dibuat per termin. Invoice dan pengingat tidak dikirim otomatis; admin harus meninjau dan menyetujui sebelum menyiapkan pengiriman.
        </p>
      </header>

      {error ? <p role="alert" className="rounded-xl border border-red-400/25 bg-red-500/10 p-3 text-sm text-red-200">{error}</p> : null}
      {notice ? <p role="status" className="rounded-xl border border-emerald-400/20 bg-emerald-500/10 p-3 text-sm text-emerald-100">{notice}</p> : null}

      <section className="space-y-4 rounded-xl border border-white/10 bg-black/20 p-4">
        <div>
          <h3 className="text-base font-semibold text-white">Konfirmasi kesepakatan proyek</h3>
          <p className="mt-1 text-xs leading-5 text-white/50">Lengkapi rincian final yang disetujui klien sebelum membuat invoice. Catat referensi persetujuan tertulis, misalnya tanggal atau konteks percakapan WhatsApp. Ini adalah catatan admin, bukan pengiriman pesan otomatis.</p>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#D4AF37]/25 bg-[#D4AF37]/5 p-3">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-white">Isi otomatis dari Proposal Final</p>
            <p className="mt-1 text-xs leading-5 text-white/55">Mengambil data dari versi berstatus Final. Data hanya mengisi formulir dan tidak langsung disimpan.</p>
          </div>
          <button type="button" onClick={importFinalProposal} disabled={busy === 'import-proposal'} className="rounded-lg bg-[#D4AF37] px-4 py-2.5 text-xs font-bold uppercase tracking-wide text-black disabled:opacity-50">
            {busy === 'import-proposal' ? 'Mengambil data…' : 'Ambil Data dari Proposal Final'}
          </button>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label htmlFor="invoice-agreed-area">Luas desain final (m²)</label>
            <input id="invoice-agreed-area" type="number" min="0.1" step="0.1" value={agreedAreaInput} onChange={(event) => { setAgreedAreaInput(event.target.value); setAgreementConfirmed(false); }} placeholder="Contoh: 75" />
          </div>
          <div>
            <label htmlFor="invoice-agreed-package">Paket desain yang disepakati</label>
            <input id="invoice-agreed-package" value={agreedPackageInput} onChange={(event) => { setAgreedPackageInput(event.target.value); setAgreementConfirmed(false); }} placeholder="Contoh: Opsi 2 — 3D Modeling & Render Interior" />
          </div>
          <div className="md:col-span-2">
            <label htmlFor="invoice-agreed-scope">Lingkup pekerjaan final</label>
            <textarea id="invoice-agreed-scope" rows={3} value={agreedScopeInput} onChange={(event) => { setAgreedScopeInput(event.target.value); setAgreementConfirmed(false); }} placeholder="Tuliskan hasil pekerjaan, jumlah render, revisi, dan pengecualian yang disepakati." />
          </div>
          <div>
            <label htmlFor="invoice-agreed-schedule">Jadwal pengerjaan yang disepakati</label>
            <input id="invoice-agreed-schedule" value={agreedScheduleInput} onChange={(event) => { setAgreedScheduleInput(event.target.value); setAgreementConfirmed(false); }} placeholder="Contoh: mulai setelah DP diterima" />
          </div>
          <div>
            <label htmlFor="invoice-approval-reference">Referensi persetujuan klien</label>
            <input id="invoice-approval-reference" value={approvalReferenceInput} onChange={(event) => { setApprovalReferenceInput(event.target.value); setAgreementConfirmed(false); }} placeholder="Contoh: WhatsApp, 18 Des 2026" />
          </div>
        </div>
        <label className="flex items-start gap-3 rounded-lg border border-white/10 p-3 text-sm text-white/80">
          <input type="checkbox" checked={agreementConfirmed} onChange={(event) => setAgreementConfirmed(event.target.checked)} className="mt-1" />
          <span>Saya mengonfirmasi bahwa luas, paket, lingkup pekerjaan, jadwal, dan harga final telah disetujui klien secara tertulis.</span>
        </label>
        <div>
          <h3 className="text-base font-semibold text-white">Total biaya proyek yang disepakati</h3>
          <p className="mt-1 text-xs leading-5 text-white/50">Masukkan nilai final yang sudah disepakati dengan klien, bukan perkiraan budget dari formulir inquiry.</p>
        </div>
        <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_auto] md:items-end">
          <div>
            <label htmlFor="invoice-total-fee">Total biaya proyek (rupiah)</label>
            <input
              id="invoice-total-fee"
              type="number"
              min="100"
              step="1"
              value={totalFeeInput}
              onChange={(event) => { setTotalFeeInput(event.target.value); setAgreementConfirmed(false); }}
              placeholder="Contoh: 10000000"
            />
          </div>
          <button type="button" onClick={saveProfile} disabled={busy === 'profile'} className="rounded-lg border border-white/20 px-4 py-3 text-xs font-bold uppercase tracking-wide text-white hover:border-[#D4AF37]/60 disabled:opacity-50">
            {busy === 'profile' ? 'Menyimpan…' : 'Simpan Kesepakatan'}
          </button>
        </div>
        {profile ? (
          <div className="grid gap-3 sm:grid-cols-3">
            {stages.map((item) => (
              <article key={item.value} className="rounded-lg border border-white/10 bg-white/[0.02] p-3">
                <p className="text-xs text-white/50">{item.label} · {item.percentage}%</p>
                <p className="mt-1 text-sm font-semibold text-white">{formatRupiah(stageAmount(Number(profile.agreed_total_fee), item.value))}</p>
                <p className="mt-1 text-[11px] text-white/40">{item.description}</p>
              </article>
            ))}
          </div>
        ) : null}
      </section>

      <section className="space-y-4 rounded-xl border border-white/10 bg-black/20 p-4">
        <div>
          <h3 className="text-base font-semibold text-white">Buat invoice per termin</h3>
          <p className="mt-1 text-xs leading-5 text-white/50">Nomor invoice dibuat otomatis dengan format EA-INV-TAHUN-NOMOR. Jatuh tempo awal diusulkan 3 hari kalender setelah tanggal invoice dan dapat disesuaikan dengan kesepakatan klien.</p>
        </div>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <div>
            <label htmlFor="invoice-stage">Termin</label>
            <select id="invoice-stage" value={stage} onChange={(event) => setStage(event.target.value as Stage)}>
              {stages.map((item) => <option key={item.value} value={item.value}>{item.label} — {item.percentage}%</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="invoice-issue-date">Tanggal invoice</label>
            <input id="invoice-issue-date" type="date" value={issueDate} onChange={(event) => { setIssueDate(event.target.value); if (event.target.value) setDueDate(addCalendarDays(event.target.value, 3)); }} />
          </div>
          <div>
            <label htmlFor="invoice-due-date">Tanggal jatuh tempo</label>
            <input id="invoice-due-date" type="date" min={issueDate} value={dueDate} onChange={(event) => setDueDate(event.target.value)} />
          </div>
          <div className="flex items-end">
            <button type="button" onClick={createInvoice} disabled={!agreementReady || activeStages.includes(stage) || busy === 'create-invoice'} className="w-full rounded-lg bg-[#D4AF37] px-4 py-3 text-xs font-bold uppercase tracking-wide text-black disabled:cursor-not-allowed disabled:opacity-40">
              {busy === 'create-invoice' ? 'Membuat…' : 'Buat Draf Invoice'}
            </button>
          </div>
        </div>
        {!agreementReady ? <p className="text-xs text-amber-100/80">Lengkapi rincian kesepakatan, catat referensi persetujuan tertulis, lalu centang konfirmasi dan simpan sebelum membuat invoice.</p> : null}
        {activeStages.length === stages.length ? <p className="text-xs text-white/45">Semua termin sudah memiliki invoice aktif. Batalkan invoice yang salah sebelum membuat pengganti.</p> : null}
      </section>

      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h3 className="text-lg font-semibold text-white">Riwayat invoice</h3>
            <p className="mt-1 text-xs text-white/50">{inquiry ? inquiry.nama + ' · ' + [inquiry.jenis_kebutuhan, inquiry.jenis_proyek].filter(Boolean).join(' — ') : 'Detail inquiry'}</p>
          </div>
          <p className="text-xs text-white/45">{invoices.length} invoice tercatat</p>
        </div>

        {invoices.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/15 p-6 text-sm text-white/50">Belum ada invoice untuk inquiry ini.</div>
        ) : invoices.map((invoice) => {
          const paidTotal = invoice.payments.reduce((sum, payment) => sum + Number(payment.amount || 0), 0);
          const remaining = Math.max(0, Number(invoice.amount_due) - paidTotal);
          const isBusy = busy === invoice.id;
          const availableToSend = invoice.invoice_status === 'approved';
          return (
            <article key={invoice.id} className="space-y-4 rounded-xl border border-white/10 bg-white/[0.02] p-4 md:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-mono text-xs font-bold tracking-wide text-[#D4AF37]">{invoice.invoice_number}</p>
                  <h4 className="mt-1 text-lg font-semibold text-white">{stageTitle(invoice.installment_stage)} · {invoice.installment_percentage}%</h4>
                  <p className="mt-1 text-xs text-white/45">Diterbitkan {formatDate(invoice.issue_date)} · Jatuh tempo {formatDate(invoice.due_date)}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <span className="rounded-full border border-white/15 px-3 py-1 text-[11px] text-white/70">{invoiceStatusTitle(invoice.invoice_status)}</span>
                  <span className={'rounded-full border px-3 py-1 text-[11px] ' + (invoice.display_payment_status === 'paid' ? 'border-emerald-300/30 text-emerald-200' : invoice.display_payment_status === 'overdue' ? 'border-red-300/30 text-red-200' : 'border-amber-300/25 text-amber-100')}>
                    {paymentStatusTitle(invoice.display_payment_status)}
                  </span>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <div className="rounded-lg bg-black/20 p-3">
                  <p className="text-[11px] text-white/45">Nilai proyek</p>
                  <p className="mt-1 text-sm font-semibold text-white">{formatRupiah(Number(invoice.total_project_fee))}</p>
                </div>
                <div className="rounded-lg bg-black/20 p-3">
                  <p className="text-[11px] text-white/45">Tagihan termin</p>
                  <p className="mt-1 text-sm font-semibold text-white">{formatRupiah(Number(invoice.amount_due))}</p>
                </div>
                <div className="rounded-lg bg-black/20 p-3">
                  <p className="text-[11px] text-white/45">Sudah dibayar</p>
                  <p className="mt-1 text-sm font-semibold text-emerald-200">{formatRupiah(paidTotal)}</p>
                </div>
                <div className="rounded-lg bg-black/20 p-3">
                  <p className="text-[11px] text-white/45">Sisa tagihan</p>
                  <p className="mt-1 text-sm font-semibold text-white">{formatRupiah(remaining)}</p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {invoice.invoice_status === 'draft' ? (
                  <button type="button" onClick={() => invoiceAction(invoice, 'request_approval')} disabled={isBusy} className="rounded-lg bg-[#D4AF37] px-3 py-2 text-xs font-bold text-black disabled:opacity-50">Ajukan Persetujuan</button>
                ) : null}
                {invoice.invoice_status === 'waiting_approval' ? (
                  <button type="button" onClick={() => invoiceAction(invoice, 'approve')} disabled={isBusy} className="rounded-lg bg-emerald-300 px-3 py-2 text-xs font-bold text-black disabled:opacity-50">Setujui Invoice</button>
                ) : null}
                {availableToSend || invoice.invoice_status === 'sent' ? (
                  <button type="button" onClick={() => { setPrintQrisFailed(false); setPrintInvoiceId(invoice.id); }} className="rounded-lg border border-white/20 px-3 py-2 text-xs font-semibold text-white hover:border-[#D4AF37]/60">Simpan PDF / Cetak</button>
                ) : null}
                {availableToSend ? (
                  <>
                    <button type="button" onClick={() => openInvoiceChannel(invoice, 'whatsapp')} className="rounded-lg border border-white/20 px-3 py-2 text-xs font-semibold text-white hover:border-[#D4AF37]/60">Siapkan WhatsApp</button>
                    <button type="button" onClick={() => openInvoiceChannel(invoice, 'email')} className="rounded-lg border border-white/20 px-3 py-2 text-xs font-semibold text-white hover:border-[#D4AF37]/60">Siapkan Email</button>
                    <button type="button" onClick={() => invoiceAction(invoice, 'mark_sent', { channel: 'whatsapp' })} disabled={isBusy || !invoice.client_whatsapp_snapshot} className="rounded-lg border border-emerald-300/30 px-3 py-2 text-xs font-semibold text-emerald-100 disabled:opacity-40">Tandai Terkirim WhatsApp</button>
                    <button type="button" onClick={() => invoiceAction(invoice, 'mark_sent', { channel: 'email' })} disabled={isBusy || !invoice.client_email_snapshot} className="rounded-lg border border-emerald-300/30 px-3 py-2 text-xs font-semibold text-emerald-100 disabled:opacity-40">Tandai Terkirim Email</button>
                    <button type="button" onClick={() => invoiceAction(invoice, 'mark_sent', { channel: 'manual' })} disabled={isBusy} className="rounded-lg border border-white/15 px-3 py-2 text-xs font-semibold text-white/70 disabled:opacity-50">Tandai Terkirim Manual</button>
                  </>
                ) : null}
                {invoice.invoice_status !== 'sent' && invoice.invoice_status !== 'cancelled' && paidTotal === 0 ? (
                  <button type="button" onClick={() => invoiceAction(invoice, 'cancel')} disabled={isBusy} className="rounded-lg border border-red-300/25 px-3 py-2 text-xs font-semibold text-red-200 disabled:opacity-50">Batalkan Invoice</button>
                ) : null}
                {invoice.invoice_status === 'approved' || invoice.invoice_status === 'sent' ? (
                  <button
                    type="button"
                    onClick={() => { setPaymentInvoiceId(paymentInvoiceId === invoice.id ? null : invoice.id); setPaymentAmount(String(remaining)); setPaymentDate(localDateString()); setPaymentReference(''); setPaymentNotes(''); }}
                    disabled={remaining <= 0}
                    className="rounded-lg border border-white/20 px-3 py-2 text-xs font-semibold text-white hover:border-[#D4AF37]/60 disabled:opacity-40"
                  >
                    Catat Pembayaran
                  </button>
                ) : null}
              </div>

              {(availableToSend || invoice.invoice_status === 'sent') ? (
                <p className="text-xs leading-5 text-white/45">Simpan PDF terlebih dahulu. Saat menyiapkan WhatsApp atau email, lampirkan PDF secara manual dan tandai terkirim hanya setelah pesan benar-benar dikirim.</p>
              ) : null}

              {paymentInvoiceId === invoice.id ? (
                <div className="space-y-3 rounded-lg border border-emerald-300/15 bg-emerald-300/[0.03] p-3">
                  <h5 className="text-sm font-semibold text-white">Catat pembayaran yang sudah diverifikasi</h5>
                  <div className="grid gap-3 md:grid-cols-2">
                    <div><label htmlFor={'payment-amount-' + invoice.id}>Nominal pembayaran (rupiah)</label><input id={'payment-amount-' + invoice.id} type="number" min="1" max={remaining} step="1" value={paymentAmount} onChange={(event) => setPaymentAmount(event.target.value)} /></div>
                    <div><label htmlFor={'payment-date-' + invoice.id}>Tanggal pembayaran</label><input id={'payment-date-' + invoice.id} type="date" value={paymentDate} onChange={(event) => setPaymentDate(event.target.value)} /></div>
                    <div><label htmlFor={'payment-reference-' + invoice.id}>Referensi transaksi (opsional)</label><input id={'payment-reference-' + invoice.id} value={paymentReference} onChange={(event) => setPaymentReference(event.target.value)} placeholder="Nomor referensi jika tersedia" /></div>
                    <div><label htmlFor={'payment-notes-' + invoice.id}>Catatan verifikasi (opsional)</label><input id={'payment-notes-' + invoice.id} value={paymentNotes} onChange={(event) => setPaymentNotes(event.target.value)} placeholder="Contoh: nominal cocok dengan mutasi" /></div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={() => invoiceAction(invoice, 'record_payment', { amount: Number(paymentAmount), paidAt: paymentDate, reference: paymentReference, notes: paymentNotes })} disabled={isBusy || !paymentAmount || Number(paymentAmount) <= 0} className="rounded-lg bg-emerald-300 px-3 py-2 text-xs font-bold text-black disabled:opacity-50">Simpan Pembayaran</button>
                    <button type="button" onClick={() => setPaymentInvoiceId(null)} className="rounded-lg border border-white/15 px-3 py-2 text-xs text-white/70">Tutup</button>
                  </div>
                </div>
              ) : null}

              {invoice.payments.length ? (
                <div className="space-y-2">
                  <h5 className="text-xs font-bold uppercase tracking-wide text-white/50">Riwayat pembayaran</h5>
                  {invoice.payments.map((payment) => (
                    <div key={payment.id} className="flex flex-wrap justify-between gap-2 border-t border-white/10 pt-2 text-xs">
                      <span className="text-white/70">{formatDate(payment.paid_at)} · diverifikasi {payment.verified_by}</span>
                      <span className="flex flex-wrap items-center gap-2 font-semibold text-emerald-200">{formatRupiah(Number(payment.amount))}<button type="button" onClick={() => setPrintReceiptPaymentId(payment.id)} className="rounded-md border border-emerald-300/30 px-2 py-1 font-sans text-[10px] font-semibold text-emerald-100 hover:border-emerald-200/60">Cetak Kuitansi</button></span>
                    </div>
                  ))}
                </div>
              ) : null}

              {invoice.invoice_status === 'approved' || invoice.invoice_status === 'sent' ? (
                <div className="space-y-3 border-t border-white/10 pt-4">
                  <div>
                    <h5 className="text-sm font-semibold text-white">Draf pengingat manual</h5>
                    <p className="mt-1 text-xs text-white/45">Jadwal belum otomatis aktif. Pilih jenis pengingat saat diperlukan; semua draf tetap perlu persetujuan admin.</p>
                  </div>
                  <div className="grid gap-3 md:grid-cols-[1fr_1fr_auto] md:items-end">
                    <div><label htmlFor={'reminder-channel-' + invoice.id}>Saluran</label><select id={'reminder-channel-' + invoice.id} value={reminderChannel} onChange={(event) => setReminderChannel(event.target.value as ReminderChannel)}><option value="whatsapp">WhatsApp</option><option value="email">Email</option></select></div>
                    <div><label htmlFor={'reminder-type-' + invoice.id}>Jenis pengingat</label><select id={'reminder-type-' + invoice.id} value={reminderType} onChange={(event) => setReminderType(event.target.value as (typeof reminderTypes)[number]['value'])}>{reminderTypes.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></div>
                    <button type="button" onClick={() => createReminder(invoice)} disabled={busy === 'reminder-' + invoice.id || invoice.display_payment_status === 'paid'} className="rounded-lg border border-white/20 px-3 py-3 text-xs font-semibold text-white disabled:opacity-40">{busy === 'reminder-' + invoice.id ? 'Membuat…' : 'Buat Draf Pengingat'}</button>
                  </div>

                  {invoice.reminders.map((reminder) => {
                    const edit = reminderEdits[reminder.id] || { subject: reminder.subject || '', message_body: reminder.message_body };
                    const reminderBusy = busy === reminder.id;
                    return (
                      <div key={reminder.id} className="space-y-3 rounded-lg border border-white/10 bg-black/20 p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs font-semibold text-white">{reminder.channel === 'whatsapp' ? 'WhatsApp' : 'Email'} · {reminderTypes.find((item) => item.value === reminder.reminder_type)?.label}</p>
                          <span className="rounded-full border border-white/15 px-2 py-1 text-[10px] text-white/60">{reminderStatusTitle(reminder.status)}</span>
                        </div>
                        {reminder.status === 'draft' ? (
                          <>
                            {reminder.channel === 'email' ? <div><label htmlFor={'reminder-subject-' + reminder.id}>Subjek email</label><input id={'reminder-subject-' + reminder.id} value={edit.subject} onChange={(event) => setReminderEdits((current) => ({ ...current, [reminder.id]: { ...edit, subject: event.target.value } }))} /></div> : null}
                            <div><label htmlFor={'reminder-body-' + reminder.id}>Isi pesan untuk ditinjau</label><textarea id={'reminder-body-' + reminder.id} rows={4} value={edit.message_body} onChange={(event) => setReminderEdits((current) => ({ ...current, [reminder.id]: { ...edit, message_body: event.target.value } }))} /></div>
                            <div className="flex flex-wrap gap-2">
                              <button type="button" onClick={() => reminderAction(reminder, 'update_draft', { subject: edit.subject, messageBody: edit.message_body })} disabled={reminderBusy} className="rounded-lg border border-white/20 px-3 py-2 text-xs text-white disabled:opacity-50">Simpan Draf</button>
                              <button type="button" onClick={() => reminderAction(reminder, 'request_approval')} disabled={reminderBusy} className="rounded-lg bg-[#D4AF37] px-3 py-2 text-xs font-bold text-black disabled:opacity-50">Ajukan Persetujuan</button>
                            </div>
                          </>
                        ) : (
                          <p className="whitespace-pre-wrap text-xs leading-5 text-white/70">{reminder.message_body}</p>
                        )}
                        {reminder.status === 'waiting_approval' ? <button type="button" onClick={() => reminderAction(reminder, 'approve')} disabled={reminderBusy} className="rounded-lg bg-emerald-300 px-3 py-2 text-xs font-bold text-black disabled:opacity-50">Setujui Pengingat</button> : null}
                        {reminder.status === 'approved' ? (
                          <div className="flex flex-wrap gap-2">
                            <button type="button" onClick={() => openReminderChannel(invoice, reminder)} className="rounded-lg border border-white/20 px-3 py-2 text-xs text-white">Buka {reminder.channel === 'whatsapp' ? 'WhatsApp' : 'Email'}</button>
                            <button type="button" onClick={() => reminderAction(reminder, 'mark_sent')} disabled={reminderBusy} className="rounded-lg border border-emerald-300/25 px-3 py-2 text-xs text-emerald-100 disabled:opacity-50">Tandai Terkirim</button>
                          </div>
                        ) : null}
                        {reminder.status === 'approved' ? <p className="text-[11px] leading-5 text-white/40">Pengiriman dilakukan manual di aplikasi {reminder.channel === 'whatsapp' ? 'WhatsApp' : 'email'}. Tandai terkirim setelah benar-benar mengirim pesan.</p> : null}
                      </div>
                    );
                  })}
                </div>
              ) : null}
            </article>
          );
        })}
      </section>

      {printReceipt ? (
        <div id="receipt-print-root" className="hidden">
          <div className="invoice-paper receipt-paper">
            <div className="invoice-paper-header">
              <div>
                <img src="/ea-monogram.svg" alt="Logo EA Eryawan Agung" className="invoice-paper-logo" loading="eager" decoding="sync" />
                <p className="invoice-paper-kicker">KUITANSI PEMBAYARAN</p>
                <h1>{printReceipt.invoice.billing_name_snapshot || settings?.billing_name || 'Eryawan Agung'}</h1>
                {printReceipt.invoice.billing_contact_snapshot || settings?.billing_contact ? <p>{printReceipt.invoice.billing_contact_snapshot || settings?.billing_contact}</p> : null}
                {printReceipt.invoice.billing_address_snapshot || settings?.billing_address ? <p>{printReceipt.invoice.billing_address_snapshot || settings?.billing_address}</p> : null}
              </div>
              <div className="invoice-paper-meta">
                <strong>EA-RCP-{printReceipt.payment.paid_at.replace(/-/g, '')}-{printReceipt.payment.id.slice(0, 8).toUpperCase()}</strong>
                <p>Tanggal pembayaran: {formatDate(printReceipt.payment.paid_at)}</p>
                <p>Referensi invoice: {printReceipt.invoice.invoice_number}</p>
              </div>
            </div>
            <hr />
            <div className="invoice-paper-section">
              <p className="invoice-paper-label">Telah diterima dari</p>
              <h2>{printReceipt.invoice.client_name_snapshot}</h2>
              <p className="invoice-paper-project">Proyek / layanan: {printReceipt.invoice.project_label_snapshot}</p>
            </div>
            <div className="receipt-amount-box">
              <p className="invoice-paper-label">Jumlah yang telah diterima</p>
              <h2>{formatRupiah(Number(printReceipt.payment.amount))}</h2>
              <p>Pembayaran untuk {stageTitle(printReceipt.invoice.installment_stage)} ({printReceipt.invoice.installment_percentage}%) dari invoice {printReceipt.invoice.invoice_number}.</p>
            </div>
            <table className="invoice-paper-table">
              <thead><tr><th>Keterangan</th><th>Detail</th></tr></thead>
              <tbody>
                <tr><td>Tanggal pembayaran</td><td>{formatDate(printReceipt.payment.paid_at)}</td></tr>
                <tr><td>Metode pembayaran</td><td>{printReceipt.payment.payment_method === 'qris_shopee' ? 'QRIS Shopee' : printReceipt.payment.payment_method}</td></tr>
                {printReceipt.payment.reference ? <tr><td>Referensi transaksi</td><td>{printReceipt.payment.reference}</td></tr> : null}
                {printReceipt.payment.notes ? <tr><td>Catatan</td><td>{printReceipt.payment.notes}</td></tr> : null}
                <tr><td>Status verifikasi</td><td>Terverifikasi oleh admin pada {formatDate(printReceipt.payment.verified_at.slice(0, 10))}</td></tr>
              </tbody>
            </table>
            <p className="receipt-balance">Nilai tagihan termin: <strong>{formatRupiah(Number(printReceipt.invoice.amount_due))}</strong> · Total tercatat dibayar: <strong>{formatRupiah(printReceipt.invoice.payments.reduce((sum, item) => sum + Number(item.amount || 0), 0))}</strong></p>
            <p className="invoice-paper-footer">Kuitansi ini merupakan bukti penerimaan pembayaran yang telah diverifikasi. Terima kasih atas kepercayaan Anda kepada Eryawan Agung.</p>
          </div>
        </div>
      ) : null}

      {printInvoice ? (
        <div id="invoice-print-root" className="hidden">
          <div className="invoice-paper">
            <div className="invoice-paper-header">
              <div className="invoice-paper-issuer">
                <div className="invoice-paper-brand">
                  <img src="/ea-monogram.svg" alt="Logo EA Eryawan Agung" className="invoice-paper-logo" loading="eager" decoding="sync" />
                  <div className="invoice-paper-brand-copy">
                    <p className="invoice-paper-kicker">INVOICE</p>
                    <h1>{printInvoice.billing_name_snapshot || settings?.billing_name || 'Eryawan Agung'}</h1>
                  </div>
                </div>
                {printInvoice.billing_contact_snapshot || settings?.billing_contact ? <p>{printInvoice.billing_contact_snapshot || settings?.billing_contact}</p> : null}
                {printInvoice.billing_address_snapshot || settings?.billing_address ? <p>{printInvoice.billing_address_snapshot || settings?.billing_address}</p> : null}
              </div>
              <div className="invoice-paper-meta">
                <strong>{printInvoice.invoice_number}</strong>
                <p>Tanggal: {formatDate(printInvoice.issue_date)}</p>
                <p>Jatuh tempo: {formatDate(printInvoice.due_date)}</p>
              </div>
            </div>
            <hr />
            <div className="invoice-paper-section">
              <p className="invoice-paper-label">Ditagihkan kepada</p>
              <h2>{printInvoice.client_name_snapshot}</h2>
              {printInvoice.client_email_snapshot && printInvoice.client_email_snapshot.trim().toLowerCase() !== (printInvoice.billing_contact_snapshot || settings?.billing_contact || '').trim().toLowerCase() ? <p>{printInvoice.client_email_snapshot}</p> : null}
              {printInvoice.client_whatsapp_snapshot ? <p>{printInvoice.client_whatsapp_snapshot}</p> : null}
              <p className="invoice-paper-project">Proyek / layanan: {printInvoice.project_label_snapshot}</p>
              {profile?.agreed_package ? <p className="invoice-paper-package"><strong>Paket desain:</strong> {profile.agreed_package}</p> : null}
            </div>
            <table className="invoice-paper-table">
              <thead><tr><th>Deskripsi</th><th>Nilai proyek</th><th>Termin</th><th>Jumlah tagihan</th></tr></thead>
              <tbody><tr><td>{stageTitle(printInvoice.installment_stage)} ({printInvoice.installment_percentage}%)</td><td>{formatRupiah(Number(printInvoice.total_project_fee))}</td><td>{printInvoice.installment_percentage}%</td><td>{formatRupiah(Number(printInvoice.amount_due))}</td></tr></tbody>
            </table>
            <div className="invoice-paper-total"><span>Total yang harus dibayar</span><strong>{formatRupiah(Number(printInvoice.amount_due))}</strong></div>
            <div className="invoice-paper-payment">
              <div>
                <p className="invoice-paper-label">Metode pembayaran</p>
                <h3>QRIS Shopee</h3>
                <p>Silakan pindai QRIS di samping. Pastikan nominal pembayaran sesuai dengan total tagihan.</p>
                <p className="invoice-paper-tax">{printInvoice.tax_note_snapshot || 'Pajak tidak ditambahkan pada invoice ini.'}</p>
              </div>
              {getQrisUrl(printInvoice.qris_image_path_snapshot) && !printQrisFailed ? <img src={getQrisUrl(printInvoice.qris_image_path_snapshot)} alt="QRIS Shopee" loading="eager" decoding="sync" onError={() => setPrintQrisFailed(true)} /> : <div className="invoice-paper-no-qris">{printQrisFailed ? "QRIS tidak dapat dimuat. Periksa Pengaturan Invoice." : "QRIS belum tersedia"}</div>}
            </div>
            <p className="invoice-paper-footer">Terima kasih atas kepercayaan Anda kepada Eryawan Agung.</p>
          </div>
        </div>
      ) : null}
    </section>
  );
}
