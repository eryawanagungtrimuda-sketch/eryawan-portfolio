import { unstable_noStore as noStore } from 'next/cache';
import { createSupabaseAdminClient } from '@/lib/supabase-admin';

export type SiteDisplayMode = 'career' | 'business';

export async function getSiteDisplayMode(): Promise<SiteDisplayMode> {
  noStore();
  const supabase = createSupabaseAdminClient();
  if (!supabase) return 'business';

  const { data, error } = await supabase
    .from('site_display_settings')
    .select('mode')
    .eq('id', 1)
    .maybeSingle();

  if (error || (data?.mode !== 'career' && data?.mode !== 'business')) {
    if (error) console.error('[site-display-mode] Failed to load mode', { code: error.code });
    return 'business';
  }

  return data.mode;
}
