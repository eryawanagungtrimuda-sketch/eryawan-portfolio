'use client';

import { useEffect, useMemo, useState } from 'react';
import { createSupabaseBrowserClient } from '@/lib/supabase';
import styles from './admin-project-handover.module.css';

type HandoverStatus = 'Belum ditentukan' | 'Diserahkan' | 'Menyusul' | 'Tidak termasuk';
type Inquiry = {
  id: string;
  nama: string;
  perusahaan?: string | null;
  email: string | null;
  whatsapp: string | null;
  jenis_kebutuhan: string;
  jenis_proyek: string | null;
  paket_id?: string | null;
};
type Invoice = {
  invoice_number: string;
  project_label_snapshot: string;
  invoice_status: string;
  payment_status: string;
};
type Deliverable = { id: string; label: string; format: string; status: HandoverStatus };

const initialDeliverables: Deliverable[] = [
  { id: 'render', label: 'Gambar render final', format: 'PNG / JPG / JPEG', status: 'Belum ditentukan' },
  { id: 'layout', label: 'Gambar layout / denah', format: 'PDF', status: 'Belum ditentukan' },
  { id: 'working-drawings', label: 'Gambar kerja', format: 'PDF', status: 'Belum ditentukan' },
  { id: 'animation', label: 'Render Animation', format: 'MP4', status: 'Belum ditentukan' },
  { id: 'other', label: 'Dokumen / hasil lain sesuai kesepakatan', format: 'Sesuai kesepakatan', status: 'Belum ditentukan' },
];

function todayJakarta() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return String(values.year) + '-' + String(values.month) + '-' + String(values.day);
}

function displayDate(value: string) {
  if (!value) return '—';
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
  }).format(new Date(value + 'T00:00:00Z'));
}

export default function AdminProjectHandover({ inquiryId }: { inquiryId: string }) {
  const [inquiry, setInquiry] = useState<Inquiry | null>(null);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [handoverDate, setHandoverDate] = useState(todayJakarta());
  const [projectTitle, setProjectTitle] = useState('');
  const [scope, setScope] = useState('');
  const [deliverables, setDeliverables] = useState(initialDeliverables);
  const [notes, setNotes] = useState('');
  const [clientRepresentative, setClientRepresentative] = useState('');
  const [designerRepresentative, setDesignerRepresentative] = useState('Eryawan Agung');
  const [printMode, setPrintMode] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setLoadError('');
      try {
        const supabase = createSupabaseBrowserClient();
        const { data: { session } } = await supabase.auth.getSession();
        const response = await fetch('/api/project-inquiries/' + inquiryId + '/invoices', {
          headers: { Authorization: 'Bearer ' + (session?.access_token || '') },
        });
        const json = await response.json();
        if (!response.ok) throw new Error(json.error || 'Data proyek tidak dapat dimuat.');
        if (cancelled) return;
        const record = json.inquiry as Inquiry;
        const invoiceRecords = (json.invoices || []) as Invoice[];
        setInquiry(record);
        setInvoices(invoiceRecords);
        setProjectTitle(invoiceRecords[0]?.project_label_snapshot || record.jenis_proyek || record.jenis_kebutuhan || '');
        setScope(record.jenis_kebutuhan || '');
      } catch (error) {
        if (!cancelled) setLoadError(error instanceof Error ? error.message : 'Data proyek tidak dapat dimuat.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => { cancelled = true; };
  }, [inquiryId]);

  useEffect(() => {
    if (!printMode) return;
    const onAfterPrint = () => setPrintMode(false);
    window.addEventListener('afterprint', onAfterPrint);
    window.print();
    return () => window.removeEventListener('afterprint', onAfterPrint);
  }, [printMode]);

  const projectReference = useMemo(
    () => invoices.find((invoice) => invoice.invoice_status !== 'cancelled')?.invoice_number || '',
    [invoices],
  );

  const updateDeliverable = (id: string, status: HandoverStatus) => {
    setDeliverables((current) => current.map((item) => item.id === id ? { ...item, status } : item));
  };

  if (loading) return <section className="rounded-xl border border-white/10 p-5 text-sm text-white/60">Memuat data serah terima…</section>;
  if (loadError || !inquiry) return <section className="rounded-xl border border-red-300/20 p-5 text-sm text-red-200">{loadError || 'Data inquiry tidak ditemukan.'}</section>;

  return (
    <section className="rounded-xl border border-white/10 bg-white/[0.025] p-5 md:p-7">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.22em] text-[#D4AF37]">Dokumentasi proyek</p>
          <h2 className="mt-2 text-2xl text-white">Form Serah Terima Pekerjaan</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-white/60">Periksa lingkup dan status setiap hasil sebelum mencetak. Form ini tidak menyimpan perubahan ke database.</p>
        </div>
        <button type="button" onClick={() => setPrintMode(true)} className="rounded-md border border-[#D4AF37]/60 px-4 py-2 text-sm font-semibold text-[#F4F1EA] hover:bg-[#D4AF37]/10">Pratinjau / Cetak PDF</button>
      </div>

      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <label className={styles.field}>Tanggal serah terima
          <input type="date" value={handoverDate} onChange={(event) => setHandoverDate(event.target.value)} />
        </label>
        <label className={styles.field}>Referensi proyek / invoice (opsional)
          <input value={projectReference} readOnly placeholder="Belum ada invoice" />
        </label>
        <label className={styles.field}>Nama proyek / layanan
          <input value={projectTitle} onChange={(event) => setProjectTitle(event.target.value)} placeholder="Nama proyek" />
        </label>
        <label className={styles.field}>Nama klien
          <input value={inquiry.nama} readOnly />
        </label>
      </div>

      <label className={styles.field + ' mt-5'}>Lingkup pekerjaan yang disepakati
        <textarea value={scope} onChange={(event) => setScope(event.target.value)} rows={3} placeholder="Tuliskan lingkup yang benar-benar disepakati." />
      </label>

      <div className="mt-6">
        <h3 className="text-sm font-semibold text-white">Daftar hasil pekerjaan</h3>
        <p className="mt-1 text-xs leading-5 text-white/50">Pilih status sesuai kondisi nyata. Jangan menandai “Diserahkan” sebelum file benar-benar dikirim.</p>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[580px] border-collapse text-left text-sm">
            <thead><tr className="border-b border-white/10 text-xs text-white/50"><th className="py-3 pr-3 font-medium">Hasil pekerjaan</th><th className="py-3 pr-3 font-medium">Format</th><th className="py-3 font-medium">Status</th></tr></thead>
            <tbody>{deliverables.map((item) => (
              <tr key={item.id} className="border-b border-white/[0.07]">
                <td className="py-3 pr-3 text-white/85">{item.label}</td>
                <td className="py-3 pr-3 text-white/55">{item.format}</td>
                <td className="py-3"><select aria-label={'Status ' + item.label} value={item.status} onChange={(event) => updateDeliverable(item.id, event.target.value as HandoverStatus)} className="w-full rounded border border-white/15 bg-[#11110f] px-2 py-2 text-xs text-white">
                  {(['Belum ditentukan', 'Diserahkan', 'Menyusul', 'Tidak termasuk'] as HandoverStatus[]).map((status) => <option key={status} value={status}>{status}</option>)}
                </select></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </div>

      <label className={styles.field + ' mt-5'}>Catatan / item yang masih menyusul
        <textarea value={notes} onChange={(event) => setNotes(event.target.value)} rows={3} placeholder="Contoh: render tampak belakang menyusul pada tanggal yang disepakati." />
      </label>
      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <label className={styles.field}>Nama perwakilan klien (opsional)
          <input value={clientRepresentative} onChange={(event) => setClientRepresentative(event.target.value)} placeholder="Nama penerima pekerjaan" />
        </label>
        <label className={styles.field}>Nama penyerah pekerjaan
          <input value={designerRepresentative} onChange={(event) => setDesignerRepresentative(event.target.value)} />
        </label>
      </div>
      <p className="mt-5 text-xs leading-5 text-white/45">Dokumen hanya menyatakan status yang tercantum di dalamnya. Dokumen tidak mengubah status invoice, pembayaran, atau inquiry dan tidak mengirim file kepada klien.</p>

      {printMode ? <div id="handover-print-root" className="hidden">
        <article className="handover-paper">
          <header className="handover-header">
            <div><p className="handover-kicker">ERYAWAN AGUNG · DOKUMENTASI PROYEK</p><h1>BERITA ACARA SERAH TERIMA PEKERJAAN</h1><p className="handover-subtitle">Dokumen konfirmasi penyerahan hasil pekerjaan desain</p></div>
            <div className="handover-meta"><span>Tanggal</span><strong>{displayDate(handoverDate)}</strong>{projectReference ? <><span>Referensi</span><strong>{projectReference}</strong></> : null}</div>
          </header>
          <hr />
          <section className="handover-parties">
            <div><span>PIHAK PENERIMA</span><h2>{inquiry.nama}</h2>{inquiry.perusahaan ? <p>{inquiry.perusahaan}</p> : null}{inquiry.email ? <p>{inquiry.email}</p> : null}{inquiry.whatsapp ? <p>{inquiry.whatsapp}</p> : null}</div>
            <div><span>NAMA PROYEK / LAYANAN</span><h2>{projectTitle || 'Belum diisi'}</h2><p>Lingkup: {scope || 'Belum diisi'}</p></div>
          </section>
          <h3 className="handover-section-title">RINCIAN HASIL PEKERJAAN</h3>
          <table className="handover-table"><thead><tr><th>Hasil pekerjaan</th><th>Format</th><th>Status</th></tr></thead><tbody>{deliverables.filter((item) => item.status !== 'Tidak termasuk' || item.id === 'other').map((item) => <tr key={item.id}><td>{item.label}</td><td>{item.format}</td><td><span className={'handover-status status-' + item.status.toLowerCase().replace(/ /g, '-')} >{item.status}</span></td></tr>)}</tbody></table>
          <section className="handover-notes"><h3>CATATAN / ITEM MENYUSUL</h3><p>{notes || 'Tidak ada catatan tambahan.'}</p></section>
          <p className="handover-declaration">Dengan menandatangani dokumen ini, para pihak mengonfirmasi bahwa status hasil pekerjaan di atas telah diperiksa. Item berstatus “Menyusul” atau “Belum ditentukan” tidak dinyatakan telah diserahkan. Ketentuan lain tetap mengacu pada kesepakatan proyek.</p>
          <section className="handover-signatures"><div><p>Pihak Penerima</p><strong>{clientRepresentative || inquiry.nama}</strong><div className="signature-space" /><span>Nama & tanda tangan</span></div><div><p>Pihak Penyerah</p><strong>{designerRepresentative || 'Eryawan Agung'}</strong><div className="signature-space" /><span>Nama & tanda tangan</span></div></section>
          <footer className="handover-footer">Eryawan Agung · Dokumen serah terima pekerjaan · Simpan bersama dokumentasi proyek.</footer>
        </article>
      </div> : null}
    </section>
  );
}
