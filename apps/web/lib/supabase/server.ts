import 'server-only';
import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '@/lib/env';

/** Supabase client acting as the signed-in user. RLS applies. */
export async function createClient() {
  const store = await cookies();
  return createServerClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          // Called from a Server Component: proxy.ts refreshes cookies instead.
        }
      },
    },
  });
}

export type Viewer = {
  userId: string;
  email: string | null;
  displayName: string;
  role: 'member' | 'researcher' | 'curator' | 'admin' | 'keyholder';
  kycStatus: 'not_started' | 'pending' | 'review' | 'approved' | 'declined';
  status: 'active' | 'suspended';
  amr: { method: string }[];
  aal: string;
};

/** The signed-in user and their profile, or null. */
export async function getViewer(): Promise<Viewer | null> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) return null;
  const { data: profile } = await supabase
    .from('profiles')
    .select('display_name, role, kyc_status, status')
    .eq('user_id', claims.sub)
    .maybeSingle();
  if (!profile) return null;
  return {
    userId: claims.sub,
    email: (claims.email as string | undefined) ?? null,
    displayName: profile.display_name,
    role: profile.role,
    kycStatus: profile.kyc_status,
    status: profile.status,
    amr: (claims.amr as { method: string }[] | undefined) ?? [],
    aal: (claims.aal as string | undefined) ?? 'aal1',
  };
}
