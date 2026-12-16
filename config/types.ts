/**
 * The identity of one Ark (SPEC §14). Nothing about a particular Ark is hard-coded in the app:
 * names, domain, operator, credits, citation prefix, brand and links all come from here.
 */
export type ArkLink = { name: string; url: string };

export type ArkConfig = {
  /** Shown in the header, page titles and emails. */
  name: string;
  /** Public domain of the reading room, without protocol. */
  domain: string;
  /** Short tagline for page titles. */
  tagline: string;
  /** One-sentence description for search engines and link previews. */
  description: string;
  /** The organisation that owns and operates the Ark. */
  operator: ArkLink & { description: string };
  /** Optional credits shown in the footer after the operator. */
  builtBy?: ArkLink;
  poweredBy?: ArkLink;
  /** First part of every citation, e.g. "disclosureark.org". */
  citationPrefix: string;
  /** Prefix of every Ark ID, e.g. "DA" in DA-JDOE-000142. */
  arkIdPrefix: string;
  brand: { logo: string; accent: string; background: string };
  /** Where the Support page sends donors. */
  donateUrl?: string;
  /** Public source repository (AGPL-3.0 §13: users of a modified Ark must be offered its source). */
  sourceUrl: string;
  /** Where people write to the operator. */
  contactEmail: string;
  /** Identity checks: "didit", or "off" for a private, invite-only Ark. */
  kyc: 'didit' | 'off';
  /** Large video masters go to cold storage. */
  videoVault: boolean;
};
