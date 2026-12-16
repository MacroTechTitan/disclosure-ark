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

/** Admin and keyholder sessions also need a TOTP step-up (aal2 with a "totp" amr entry). */
export const needsTotp = (role: Role): boolean => role === 'admin' || role === 'keyholder';

export function hasTotpStepUp(amr: AmrEntry[] | undefined, aal: string | undefined): boolean {
  return aal === 'aal2' && (amr ?? []).some((a) => a.method === 'totp');
}

export function sessionSatisfiesRole(
  role: Role,
  strength: 'passkey' | 'totp' | 'basic',
  amr?: AmrEntry[],
  aal?: string,
): boolean {
  if (needsTotp(role)) return strength === 'passkey' && hasTotpStepUp(amr, aal);
  if (needsPasskey(role)) return strength === 'passkey';
  if (needsStrongAuth(role)) return strength !== 'basic';
  return true;
}
