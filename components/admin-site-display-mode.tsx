'use client';

import { useCallback, useEffect, useState } from 'react';
import { createSupabaseBrowserClient } from '@/lib/supabase';

type SiteDisplayMode = 'career' | 'business';

type Settings = {
  id: number;
  mode: SiteDisplayMode;
  updated_by: string | null;
  updated_at: string;
};

export default function AdminSiteDisplayMode() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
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
      const response = await authedFetch('/api/admin/site-display-mode');
      const json = await response.json();
      if (!response.ok) setError(json.error || 'Gagal memuat mode website.');
      else setSettings(json.data as Settings);
    } catch {
      setError('Mode website belum dapat dimuat. Periksa koneksi lalu coba lagi.');
    } finally {
      setLoading(false);
    }
  }, [authedFetch]);

  useEffect(() => { void load(); }, [load]);

  const saveMode = async (mode: SiteDisplayMode) => {
    if (settings?.mode === mode || saving) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const response = await authedFetch('/api/admin/site-display-mode', {
        method: 'PATCH',
        body: JSON.stringify({ mode }),
      });
      const json = await response.json();
      if (!response.ok) {
        setError(json.error || 'Mode website belum berhasil disimpan.');
      } else {
        setSettings(json.data as Settings);
        setNotice(mode === 'career'
          ? 'Mode Karier aktif. Menu layanan dan tombol pengajuan proyek akan disembunyikan pada kunjungan website berikutnya.'
          : 'Mode Bisnis aktif. Menu layanan dan tombol pengajuan proyek kembali ditampilkan.');
      }
    } catch {
      setError('Mode website belum berhasil disimpan. Periksa koneksi lalu coba lagi.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <section className="rounded-2xl border border-white/10 bg-white/[0.02] p-6 text-sm text-white/60">Memuat pengaturan mode website…</section>;
  }

  return (
    <section className="space-y-5 rounded-2xl border border-[#D4AF37]/25 bg-white/[0.015] p-4 md:p-6">
      <header className="border-b border-white/10 pb-5">
        <p className="font-mono text-[10px] font-bold uppercase tracking-[0.24em] text-[#D4AF37]">Pengaturan Tampilan Publik</p>
        <h2 className="mt-2 text-2xl font-semibold text-white">Mode Website</h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-white/60">
          Pilih fokus tampilan website tanpa mengubah desain halaman, portofolio, informasi kontak, atau data inquiry, proposal, dan invoice.
        </p>
      </header>

      {error ? <p role="alert" className="rounded-xl border border-red-400/25 bg-red-500/10 p-3 text-sm text-red-200">{error}</p> : null}
      {notice ? <p role="status" className="rounded-xl border border-emerald-400/20 bg-emerald-500/10 p-3 text-sm text-emerald-100">{notice}</p> : null}

      <div className="grid gap-3 md:grid-cols-2">
        <button
          type="button"
          onClick={() => void saveMode('career')}
          disabled={saving}
          aria-pressed={settings?.mode === 'career'}
          className={`rounded-xl border p-4 text-left transition disabled:cursor-wait disabled:opacity-60 ${settings?.mode === 'career' ? 'border-[#D4AF37] bg-[#D4AF37]/10' : 'border-white/10 bg-black/20 hover:border-[#D4AF37]/45'}`}
        >
          <span className="block text-base font-semibold text-white">Mode Karier</span>
          <span className="mt-2 block text-sm leading-6 text-white/60">Sembunyikan menu Layanan dan tombol yang mengarah ke Susun Brief Awal atau pengajuan paket. Portofolio dan kontak profesional tetap tampil.</span>
          <span className="mt-3 block font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[#D4AF37]">{settings?.mode === 'career' ? 'Mode aktif' : 'Aktifkan Mode Karier'}</span>
        </button>
        <button
          type="button"
          onClick={() => void saveMode('business')}
          disabled={saving}
          aria-pressed={settings?.mode === 'business'}
          className={`rounded-xl border p-4 text-left transition disabled:cursor-wait disabled:opacity-60 ${settings?.mode === 'business' ? 'border-[#D4AF37] bg-[#D4AF37]/10' : 'border-white/10 bg-black/20 hover:border-[#D4AF37]/45'}`}
        >
          <span className="block text-base font-semibold text-white">Mode Bisnis</span>
          <span className="mt-2 block text-sm leading-6 text-white/60">Tampilkan kembali menu Layanan dan CTA untuk calon klien seperti biasa.</span>
          <span className="mt-3 block font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[#D4AF37]">{settings?.mode === 'business' ? 'Mode aktif' : 'Aktifkan Mode Bisnis'}</span>
        </button>
      </div>

      <p className="text-xs leading-5 text-white/45">
        Mode saat ini: <strong className="text-white/75">{settings?.mode === 'career' ? 'Karier' : 'Bisnis'}</strong>. Setelah menyimpan, buka ulang halaman website publik untuk melihat perubahan.
      </p>
    </section>
  );
}
