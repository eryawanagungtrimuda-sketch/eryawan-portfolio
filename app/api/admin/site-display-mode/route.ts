import { NextResponse } from 'next/server';
import { getAdminRequestContext } from '@/lib/admin-api-auth';
import { createSupabaseAdminClient } from '@/lib/supabase-admin';

export async function GET(request: Request) {
  const auth = await getAdminRequestContext(request);
  if ('response' in auth) return auth.response;

  const supabase = createSupabaseAdminClient();
  if (!supabase) return NextResponse.json({ error: 'Konfigurasi server belum siap.' }, { status: 503 });

  const { data, error } = await supabase
    .from('site_display_settings')
    .select('id,mode,updated_by,updated_at')
    .eq('id', 1)
    .single();

  if (error || !data) {
    console.error('[site-display-mode][GET]', { code: error?.code });
    return NextResponse.json({ error: 'Gagal memuat mode website.' }, { status: 500 });
  }

  return NextResponse.json({ data });
}

export async function PATCH(request: Request) {
  const auth = await getAdminRequestContext(request);
  if ('response' in auth) return auth.response;

  const body = await request.json().catch(() => null) as { mode?: unknown } | null;
  if (!body || (body.mode !== 'career' && body.mode !== 'business')) {
    return NextResponse.json({ error: 'Pilih Mode Karier atau Mode Bisnis.' }, { status: 400 });
  }

  const supabase = createSupabaseAdminClient();
  if (!supabase) return NextResponse.json({ error: 'Konfigurasi server belum siap.' }, { status: 503 });

  const { data, error } = await supabase
    .from('site_display_settings')
    .upsert({
      id: 1,
      mode: body.mode,
      updated_by: auth.email,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'id' })
    .select('id,mode,updated_by,updated_at')
    .single();

  if (error || !data) {
    console.error('[site-display-mode][PATCH]', { code: error?.code });
    return NextResponse.json({ error: 'Mode website belum berhasil disimpan.' }, { status: 500 });
  }

  return NextResponse.json({ data });
}
