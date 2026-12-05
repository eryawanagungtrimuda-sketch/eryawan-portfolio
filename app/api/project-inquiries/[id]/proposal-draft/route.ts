import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { isAllowedAdminEmail } from '@/lib/admin-auth';
import { servicePackages } from '@/lib/service-packages';

type InquiryRow = {
  id: string;
  nama: string;
  perusahaan: string | null;
   paket_id: string | null;
  jenis_kebutuhan: string;
  jenis_proyek: string | null;
  lokasi_project: string | null;
  estimasi_luas: string | null;
  tahap_project: string | null;
  timeline: string | null;
  budget_range: string | null;
  kebutuhan_utama: string;
  status_file: string | null;
  status: string;
  source: string;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  utm_content: string | null;
};

const selectColumns = 'id,nama,perusahaan,paket_id,jenis_kebutuhan,jenis_proyek,lokasi_project,estimasi_luas,tahap_project,timeline,budget_range,kebutuhan_utama,status_file,status,source,utm_source,utm_medium,utm_campaign,utm_content';

function safeValue(value: string | null | undefined) {
  const v = typeof value === 'string' ? value.trim() : '';
  return v || 'Belum diisi';
}

function normalizeText(value: string) {
  return value.replace(/\r\n/g, '\n').trim();
}

async function getAuthedSupabase(request: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return { error: NextResponse.json({ error: 'Konfigurasi server belum siap.' }, { status: 500 }) };
  const authHeader = request.headers.get('authorization');
  if (!authHeader) return { error: NextResponse.json({ error: 'Unauthorized.' }, { status: 401 }) };
  const supabase = createClient(url, key, { global: { headers: { Authorization: authHeader } } });
  const { data } = await supabase.auth.getUser();
  if (!data.user) return { error: NextResponse.json({ error: 'Unauthorized.' }, { status: 401 }) };
  if (!isAllowedAdminEmail(data.user.email)) return { error: NextResponse.json({ error: 'Forbidden.' }, { status: 403 }) };
  return { supabase };
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return NextResponse.json({ error: 'OPENAI_API_KEY belum tersedia. Silakan hubungi admin sistem.' }, { status: 500 });

  const auth = await getAuthedSupabase(request); if ('error' in auth) return auth.error;
  const { id } = await params;
  if (!id) return NextResponse.json({ error: 'ID inquiry tidak valid.' }, { status: 400 });

  const { data, error } = await auth.supabase.from('project_inquiries').select(selectColumns).eq('id', id).single<InquiryRow>();
  if (error || !data) return NextResponse.json({ error: 'Inquiry tidak ditemukan.' }, { status: 404 });

  const selectedPackage = servicePackages.find((item) => item.id === data.paket_id);
  const selectedPackageLabel = selectedPackage
    ? `${selectedPackage.option} — ${selectedPackage.title}`
    : 'Belum dipilih';

  const selectedPackageNote =
    data.paket_id === "render-animation"
      ? "Render Animation mandiri menggunakan gambar render interior maupun eksterior yang disediakan klien atau dibuat Eryawan Agung. Harga mengikuti durasi video final: 5–8 detik Rp250.000; 9–15 detik Rp600.000; 16–30 detik Rp1.200.000; 31–45 detik Rp1.800.000; 46–60 detik Rp2.400.000; di atas 60 detik perlu penawaran khusus. Jangan menganggap pembuatan model 3D atau pembuatan ulang gambar render termasuk."
      : ["opsi-2", "opsi-3", "opsi-4"].includes(data.paket_id || "")
        ? "Opsi 2–4 sudah termasuk bonus 1 video Render Animation gratis dengan durasi maksimal 60 detik. Jangan menambahkan biaya untuk bonus ini; tarif layanan Render Animation mandiri hanya berlaku jika dipesan tanpa Opsi 2–4."
        : "Ikuti lingkup paket yang dipilih; jangan mengarang harga atau keluaran.";

  const prompt = `Anda adalah Eryawan Agung, desainer interior profesional.
Tugas: buat dua keluaran yang terpisah berdasarkan data inquiry:
1. draft: proposal awal yang lengkap dan rapi untuk ditinjau admin.
2. followUpMessage: balasan WhatsApp singkat yang siap ditinjau dan dikirim kepada calon klien.
Nada umum: profesional, hangat, personal, jelas, dan tidak bertele-tele.

Aturan untuk draft proposal:
- Gunakan Bahasa Indonesia yang profesional dan mudah dipahami.
- Draft proposal boleh lebih lengkap karena berfungsi sebagai bahan review, bukan pesan WhatsApp.
- Jangan menganggap project sudah disetujui.
- Jangan memberikan harga final jika budget belum jelas.
- Jangan menjanjikan timeline pasti jika data belum lengkap.
- Jelaskan bahwa ruang lingkup, timeline, dan budget final perlu dikonfirmasi jika memang relevan.
- Jangan membuat testimoni, award, klaim klien, atau detail proyek palsu.
- Jangan mengarang layanan berlebihan.
- Untuk informasi yang memang penting tetapi belum tersedia, gunakan frasa yang wajar seperti perlu dikonfirmasi.
- Gunakan hanya informasi dari inquiry. Jangan mengisi kekosongan dengan asumsi.
- Paket yang dipilih adalah acuan utama untuk lingkup layanan.
- Sumber, medium, kampanye, dan konten promosi adalah konteks internal tambahan. Gunakan hanya jika selaras dengan brief; jangan menganggap nama kampanye sebagai bukti kebutuhan, jenis proyek, budget, atau preferensi calon klien.
- Jangan menyebut metadata UTM atau istilah tracking dalam proposal maupun balasan WhatsApp.
- Jangan meminta atau mengulang informasi kontak yang tidak diperlukan; data email dan nomor WhatsApp tidak perlu dikirim ke AI untuk menyusun isi.

Struktur wajib untuk draft proposal:
1. Judul
2. Salam Pembuka
3. Ringkasan Kebutuhan
4. Pemahaman Awal
5. Rekomendasi Langkah Awal
6. Ruang Lingkup Awal yang Mungkin
7. Data Tambahan yang Perlu Dikonfirmasi
8. Catatan Timeline dan Budget
9. Penutup
- Jangan memasukkan bagian Pesan Follow-up WhatsApp ke dalam draft proposal. Balasan WhatsApp harus ada hanya pada field followUpMessage.

Aturan khusus untuk followUpMessage:
- Ini adalah balasan langsung untuk calon klien melalui WhatsApp, bukan proposal, bukan surat formal, dan bukan ringkasan seluruh proposal.
- Tulis 3-5 kalimat singkat, idealnya sekitar 40-80 kata.
- Gunakan sapaan percakapan yang natural. Jangan menggunakan format Kepada Yth.
- Sebutkan secara singkat pemahaman terhadap kebutuhan utama atau jenis layanan yang diminta, dengan detail yang benar-benar berasal dari inquiry.
- Tanyakan hanya 1-2 informasi paling penting yang belum diisi dan diperlukan untuk langkah berikutnya. Jangan menanyakan ulang informasi yang sudah tersedia.
- Jika informasi yang ada sudah cukup untuk memulai diskusi, ajak calon klien ke langkah berikutnya secara sederhana tanpa menambah pertanyaan yang tidak perlu.
- Hindari daftar bullet, judul bagian, uraian panjang, disclaimer generik, dan pengulangan isi proposal.
- Jangan menyebut harga atau timeline pasti yang belum disepakati.
- Jangan menyertakan nomor telepon atau kalimat yang meminta klien menghubungi WhatsApp, karena pesan ini sendiri akan dikirim melalui WhatsApp.
- Jangan mengubah atau menebak nama calon klien. Jika nama kosong atau jelas berupa placeholder/teks yang tidak wajar untuk sapaan, cukup gunakan Halo tanpa menyebut nama.

Data inquiry:
- Nama: ${safeValue(data.nama)}
- Perusahaan / Brand / Instansi: ${safeValue(data.perusahaan)}
 - Jenis kebutuhan: ${safeValue(data.jenis_kebutuhan)}
- Jenis proyek: ${safeValue(data.jenis_proyek)}
- Paket yang diminati: ${selectedPackageLabel}
- Catatan layanan: ${selectedPackageNote}
- Lokasi project: ${safeValue(data.lokasi_project)}
- Estimasi luas: ${safeValue(data.estimasi_luas)}
- Tahap project: ${safeValue(data.tahap_project)}
- Timeline: ${safeValue(data.timeline)}
- Range budget: ${safeValue(data.budget_range)}
- Status file: ${safeValue(data.status_file)}
- Kebutuhan utama: ${safeValue(data.kebutuhan_utama)}
- Status inquiry: ${safeValue(data.status)}
- Sumber inquiry: ${safeValue(data.source)}
- Sumber promosi (konteks internal): ${safeValue(data.utm_source)}
- Medium promosi (konteks internal): ${safeValue(data.utm_medium)}
- Kampanye promosi (konteks internal): ${safeValue(data.utm_campaign)}
- Konten promosi (konteks internal): ${safeValue(data.utm_content)}

Output wajib berupa JSON valid tanpa teks tambahan:
{"draft":"...","followUpMessage":"..."}`;

  try {
    const response = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        input: [{ role: 'user', content: [{ type: 'input_text', text: prompt }] }],
        temperature: 0.3,
        max_output_tokens: 1200,
      }),
    });

    if (!response.ok) return NextResponse.json({ error: 'Draft proposal belum berhasil dibuat. Silakan coba lagi.' }, { status: 502 });

    const result = await response.json();
    const outputText = result.output_text || result.output?.[0]?.content?.[0]?.text || '';
    const raw = normalizeText(String(outputText)).replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```$/i, '').trim();

    let parsed: { draft?: string; followUpMessage?: string } | null = null;
    try { parsed = JSON.parse(raw); } catch { parsed = null; }
    if (!parsed?.draft?.trim()) return NextResponse.json({ error: 'Draft proposal belum berhasil dibuat. Silakan coba lagi.' }, { status: 502 });

    return NextResponse.json({ draft: normalizeText(parsed.draft), followUpMessage: normalizeText(parsed.followUpMessage || '') });
  } catch {
    return NextResponse.json({ error: 'Draft proposal belum berhasil dibuat. Silakan coba lagi.' }, { status: 500 });
  }
}
