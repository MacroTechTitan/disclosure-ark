/**
 * Citations (SPEC §6). Generated deterministically from database fields, never by AI.
 * No Node built-ins here: this module is also bundled for the browser.
 */
export type DatePrecision = 'day' | 'month' | 'year' | 'decade' | 'unknown';

export interface CitableRecord {
  arkId: string;
  originalFilename: string;
  title?: string | null;
  recordDate?: string | null; // ISO date (YYYY-MM-DD)
  recordDatePrecision?: DatePrecision;
  archiveName: string;
  folderDisplayPath: string;
  researcherPublicName: string;
}

export const SITE = 'disclosureark.org';

/** Short citation, the required minimum: disclosureark.org / {archive.name} / {original_filename} */
export function shortCitation(r: Pick<CitableRecord, 'archiveName' | 'originalFilename'>): string {
  return `${SITE} / ${r.archiveName} / ${r.originalFilename}`;
}

/** Year of record_date, or "n.d." when there is no inferred record date. */
export function citationYear(r: Pick<CitableRecord, 'recordDate' | 'recordDatePrecision'>): string {
  if (!r.recordDate || r.recordDatePrecision === 'unknown') return 'n.d.';
  return r.recordDate.slice(0, 4);
}

/** Accessed date: ISO 8601 calendar date in UTC. */
export function accessedDate(today: Date): string {
  return today.toISOString().slice(0, 10);
}

/**
 * Full citation:
 * {researcher.public_name} ({year or "n.d."}). "{title || original_filename}." {archive.name}, {folder.display_path}.
 * Disclosure Ark, ISILP. Ark ID {ark_id}. https://disclosureark.org/r/{ark_id}. Accessed {today}.
 */
export function fullCitation(r: CitableRecord, today: Date): string {
  const title = r.title && r.title.trim() !== '' ? r.title : r.originalFilename;
  return (
    `${r.researcherPublicName} (${citationYear(r)}). "${title}." ${r.archiveName}, ${r.folderDisplayPath}. ` +
    `Disclosure Ark, ISILP. Ark ID ${r.arkId}. https://${SITE}/r/${r.arkId}. Accessed ${accessedDate(today)}.`
  );
}

/** Collection citation: disclosureark.org / Collections / {collection.title} */
export function collectionCitation(c: { title: string; slug: string }): { text: string; url: string } {
  return { text: `${SITE} / Collections / ${c.title}`, url: `https://${SITE}/c/${c.slug}` };
}
