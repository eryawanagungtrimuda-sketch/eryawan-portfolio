'use client';

import { useCallback, useEffect, useState, type ChangeEvent } from 'react';
import { createSupabaseBrowserClient } from '@/lib/supabase';

type InvoiceSettings = {
  id: number;
  billing_name: string | null;
  billing_contact: string | null;
  billing_address: string | null;
  qris_image_path: string | null;
  tax_note: string;
};

export default function AdminInvoiceSettings() {
  const [settings, setSettings] = useState<InvoiceSettings | null>(null);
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
      const response = await authedFetch('/api/admin/invoice-settings');
      const json = await response.json();
      if (!response.ok) setError(json.error || 'Gagal memuat pengaturan invoice.');
      else setSettings(json.data as InvoiceSettings);
    } catch {
      setError('Pengaturan belum dapat dimuat. Periksa koneksi lalu coba lagi.');
    } finally {
      setLoading(false);
    }
  }, [authedFetch]);

  useEffect(() => { void load(); }, [load]);

  const saveSettings = async () => {
    if (!settings) return;
    setBusy('settings');
    setError('');
    setNotice('');
    try {
      const response = await authedFetch('/api/admin/invoice-settings', {
        method: 'PATCH',
        body: JSON.stringify({
          billingName: settings.billing_name || '',
          billingContact: settings.billing_contact || '',
          billingAddress: settings.billing_address || '',
        }),
      });
      const json = await response.json();
      if (!response.ok) setError(json.error || 'Gagal menyimpan pengaturan invoice.');
      else {
        setSettings(json.data as InvoiceSettings);
        setNotice('Identitas penagih berhasil disimpan.');
      }
    } catch {
      setError('Identitas penagih belum berhasil disimpan.');
    } finally {
      setBusy('');
    }
  };

  const uploadQris = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setError('QRIS harus berupa gambar PNG, JPG, atau WebP.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setError('Ukuran gambar QRIS maksimal 2 MB.');
      return;
    }

    setBusy('qris');
    setError('');
    setNotice('');
    try {
      const extension = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
      const path = 'qris/qris-' + Date.now() + '.' + extension;
      const supabase = createSupabaseBrowserClient();
      const { error: uploadError } = await supabase.storage
        .from('invoice-assets')
        .upload(path, file, { contentType: file.type, cacheControl: '3600', upsert: false });
      if (uploadError) {
        setError('Gambar QRIS belum berhasil diunggah. Periksa koneksi dan izin admin.');
        return;
      }

      const response = await authedFetch('/api/admin/invoice-settings', {
        method: 'PATCH',
        body: JSON.stringify({ qrisImagePath: path }),
      });
      const json = await response.json();
      if (!response.ok) {
        setError(json.error || 'Gambar terunggah, tetapi pengaturan QRIS belum tersimpan.');
      } else {
        setSettings(json.data as InvoiceSettings);
        setNotice('QRIS berhasil diunggah dan disimpan. Invoice baru dapat menggunakan QRIS ini setelah invoice disetujui.');
      }
    } catch {
      setError('Gambar QRIS belum berhasil diunggah.');
    } finally {
      setBusy('');
    }
  };

  const qrisUrl = settings?.qris_image_path
    ? createSupabaseBrowserClient().storage.from('invoice-assets').getPublicUrl(settings.qris_image_path).data.publicUrl
    : '';

  if (loading) {
    return <section className="rounded-2xl border border-white/10 bg-white/[0.02] p-6 text-sm text-white/60">Memuat pengaturan invoice…</section>;
  }

  return (
    <section className="space-y-6 rounded-2xl border border-[#D4AF37]/25 bg-white/[0.015] p-4 md:p-6">
      <header className="border-b border-white/10 pb-5">
        <p className="font-mono text-[10px] font-bold uppercase tracking-[0.24em] text-[#D4AF37]">Pengaturan Administrasi</p>
        <h2 className="mt-2 text-2xl font-semibold text-white">Invoice & Pembayaran</h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-white/60">
          Kelola identitas penagih dan QRIS yang digunakan untuk invoice. Pengaturan ini berlaku bersama untuk invoice baru; invoice yang telah disetujui tetap memakai salinan pengaturan saat persetujuan.
        </p>
      </header>

      {error ? <p role="alert" className="rounded-xl border border-red-400/25 bg-red-500/10 p-3 text-sm text-red-200">{error}</p> : null}
      {notice ? <p role="status" className="rounded-xl border border-emerald-400/20 bg-emerald-500/10 p-3 text-sm text-emerald-100">{notice}</p> : null}

      <section className="space-y-4 rounded-xl border border-white/10 bg-black/20 p-4">
        <div>
          <h3 className="text-base font-semibold text-white">Identitas penagih</h3>
          <p className="mt-1 text-xs leading-5 text-white/50">Informasi ini akan dicantumkan pada invoice yang dibuat berikutnya.</p>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label htmlFor="invoice-settings-billing-name">Nama penagih / usaha</label>
            <input id="invoice-settings-billing-name" value={settings?.billing_name || ''} onChange={(event) => setSettings((current) => current ? { ...current, billing_name: event.target.value } : current)} placeholder="Nama yang dicantumkan pada invoice" />
          </div>
          <div>
            <label htmlFor="invoice-settings-billing-contact">Kontak penagih</label>
            <input id="invoice-settings-billing-contact" value={settings?.billing_contact || ''} onChange={(event) => setSettings((current) => current ? { ...current, billing_contact: event.target.value } : current)} placeholder="Email atau nomor WhatsApp" />
          </div>
          <div className="md:col-span-2">
            <label htmlFor="invoice-settings-billing-address">Alamat / informasi tambahan (opsional)</label>
            <textarea id="invoice-settings-billing-address" rows={2} value={settings?.billing_address || ''} onChange={(event) => setSettings((current) => current ? { ...current, billing_address: event.target.value } : current)} placeholder="Alamat usaha atau informasi penagih jika diperlukan" />
          </div>
        </div>
        <button type="button" onClick={saveSettings} disabled={busy === 'settings' || !settings} className="rounded-lg bg-[#D4AF37] px-4 py-2.5 text-xs font-bold uppercase tracking-wide text-black disabled:opacity-50">
          {busy === 'settings' ? 'Menyimpan…' : 'Simpan Identitas Penagih'}
        </button>
      </section>

      <section className="space-y-4 rounded-xl border border-white/10 bg-black/20 p-4">
        <div>
          <h3 className="text-base font-semibold text-white">QRIS Shopee</h3>
          <p className="mt-1 text-xs leading-5 text-white/50">Unggah gambar QRIS resmi. File PNG, JPG, atau WebP maksimal 2 MB.</p>
        </div>
        <label htmlFor="invoice-settings-qris-upload">Gambar QRIS Shopee</label>
        <input id="invoice-settings-qris-upload" type="file" accept="image/png,image/jpeg,image/webp" onChange={uploadQris} disabled={busy === 'qris'} />
        {busy === 'qris' ? <p className="text-xs text-[#D4AF37]">Mengunggah QRIS…</p> : null}
        {qrisUrl ? (
          <div className="flex flex-wrap items-center gap-4 rounded-lg border border-white/10 p-3">
            <img src={qrisUrl} alt="QRIS Shopee yang tersimpan" className="h-40 w-40 rounded-md bg-white object-contain p-2" />
            <div className="max-w-xl text-sm text-white/70">
              <p className="font-semibold text-white">QRIS tersimpan</p>
              <p className="mt-1 text-xs leading-5 text-white/50">Invoice yang baru disetujui akan menggunakan QRIS ini. Invoice lama tidak berubah.</p>
            </div>
          </div>
        ) : (
          <p className="rounded-lg border border-amber-300/20 bg-amber-300/5 p-3 text-xs leading-5 text-amber-100/80">QRIS belum diunggah. Persetujuan invoice akan terkunci sampai QRIS resmi tersedia.</p>
        )}
        <p className="text-xs leading-5 text-white/45">Catatan pajak pada invoice saat ini: “Pajak tidak ditambahkan pada invoice ini.”</p>
      </section>
    </section>
  );
}
