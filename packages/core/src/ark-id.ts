/** Ark IDs (SPEC §3): DA-{ARCHIVECODE}-{6-digit per-archive sequence}, e.g. DA-JDOE-000142. */
export const ARCHIVE_CODE_RE = /^[A-Z0-9]{2,12}$/;
export const ARK_ID_RE = /^DA-([A-Z0-9]{2,12})-([0-9]{6,})$/;

export function formatArkId(archiveCode: string, seq: number): string {
  if (!ARCHIVE_CODE_RE.test(archiveCode)) throw new Error(`invalid archive code: ${archiveCode}`);
  if (!Number.isInteger(seq) || seq < 1) throw new Error(`invalid sequence: ${seq}`);
  return `DA-${archiveCode}-${String(seq).padStart(6, '0')}`;
}

export function parseArkId(arkId: string): { archiveCode: string; seq: number } | null {
  const m = ARK_ID_RE.exec(arkId);
  if (!m) return null;
  return { archiveCode: m[1] as string, seq: Number(m[2]) };
}

export const isArkId = (s: string): boolean => ARK_ID_RE.test(s);

export const arkUrl = (arkId: string, origin = 'https://disclosureark.org'): string => `${origin}/r/${arkId}`;
