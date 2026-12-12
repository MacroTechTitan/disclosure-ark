/** Roles (SPEC §2). RLS is the enforcement layer; these helpers only shape the UI. */
export const ROLES = ['member', 'researcher', 'curator', 'admin', 'keyholder'] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  member: 'Member',
  researcher: 'Researcher',
  curator: 'Curator',
  admin: 'Admin',
  keyholder: 'Keyholder',
};

/** Researcher and above must use a passkey or TOTP on every session. */
export const needsStrongAuth = (role: Role): boolean => role !== 'member';

/** Curator, admin and keyholder accounts must use passkeys (SPEC §12). */
export const needsPasskey = (role: Role): boolean => role === 'curator' || role === 'admin' || role === 'keyholder';

export type AmrEntry = { method: string; timestamp?: number };

export function sessionStrength(amr: AmrEntry[] | undefined, aal: string | undefined): 'passkey' | 'totp' | 'basic' {
  const methods = new Set((amr ?? []).map((a) => a.method));
  if (methods.has('passkey') || methods.has('webauthn')) return 'passkey';
  if (methods.has('totp') || aal === 'aal2') return 'totp';
  return 'basic';
}

export function sessionSatisfiesRole(role: Role, strength: 'passkey' | 'totp' | 'basic'): boolean {
  if (needsPasskey(role)) return strength === 'passkey';
  if (needsStrongAuth(role)) return strength !== 'basic';
  return true;
}
