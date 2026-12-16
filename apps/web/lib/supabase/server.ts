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
  siteAdmin: boolean;
  /** What the database itself grants this session (public.my_access); RLS uses the same rules. */
  access: Access;
};

export type Access = {
  is_member: boolean;
  is_researcher: boolean;
  is_admin: boolean;
  is_keyholder: boolean;
  is_site_admin: boolean;
  has_passkey_session: boolean;
  has_totp_session: boolean;
  kyc_required: boolean;
};

const NO_ACCESS: Access = {
  is_member: false, is_researcher: false, is_admin: false, is_keyholder: false, is_site_admin: false,
  has_passkey_session: false, has_totp_session: false, kyc_required: true,
};

/** The signed-in user and their profile, or null. */
export async function getViewer(): Promise<Viewer | null> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) return null;
  const { data: profile } = await supabase
    .from('profiles')
    .select('display_name, role, kyc_status, status, site_admin')
    .eq('user_id', claims.sub)
    .maybeSingle();
  if (!profile) return null;
  const { data: access } = await supabase.rpc('my_access').maybeSingle<Access>();
  return {
    userId: claims.sub,
    email: (claims.email as string | undefined) ?? null,
    displayName: profile.display_name,
    role: profile.role,
    kycStatus: profile.kyc_status,
    status: profile.status,
    amr: (claims.amr as { method: string }[] | undefined) ?? [],
    aal: (claims.aal as string | undefined) ?? 'aal1',
    siteAdmin: Boolean(profile.site_admin),
    access: access ?? NO_ACCESS,
  };
}

/** Public settings readable before sign-in (the KYC feature flag). */
export async function getPublicSettings(): Promise<{ kyc_required: boolean }> {
  const supabase = await createClient();
  const { data } = await supabase.rpc('public_settings').maybeSingle<{ kyc_required: boolean }>();
  return data ?? { kyc_required: true };
}
