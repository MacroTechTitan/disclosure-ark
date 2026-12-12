import 'server-only';
import { createClient as createAnon } from '@supabase/supabase-js';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '@/lib/env';

export type HomeStats = {
  records: number;
  archives: number;
  earliestYear: number | null;
  lastAnchorAt: string | null;
  lastAnchorBlock: number | null;
  mock: boolean;
};

/** Phase 2 preview figures. Replaced by public_stats() once STATS_MODE=live. */
export const MOCK_STATS: HomeStats = {
  records: 12480,
  archives: 37,
  earliestYear: 1947,
  lastAnchorAt: '2026-12-12T02:14:07Z',
  lastAnchorBlock: 976214,
  mock: true,
};

export async function getHomeStats(): Promise<HomeStats> {
  if (process.env.STATS_MODE !== 'live' || !SUPABASE_ANON_KEY) return MOCK_STATS;
  try {
    const supabase = createAnon(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false } });
    const { data, error } = await supabase.rpc('public_stats').single<{
      records_preserved: number;
      researcher_archives: number;
      earliest_record_year: number | null;
      last_anchor_at: string | null;
      last_anchor_block: number | null;
    }>();
    if (error || !data) return MOCK_STATS;
    return {
      records: Number(data.records_preserved),
      archives: Number(data.researcher_archives),
      earliestYear: data.earliest_record_year,
      lastAnchorAt: data.last_anchor_at,
      lastAnchorBlock: data.last_anchor_block,
      mock: false,
    };
  } catch {
    return MOCK_STATS;
  }
}
