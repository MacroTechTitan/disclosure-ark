import type { ArkConfig } from './types.ts';

/** Disclosure Ark's own values (SPEC §0, §14). */
const disclosureArk: ArkConfig = {
  name: 'Disclosure Ark',
  domain: 'disclosureark.org',
  tagline: 'the record, preserved',
  description:
    'A permanent, private archive of exopolitics research, testimony and historical documents. Write-once. Never deleted. A research archive of ISILP.',
  operator: { name: 'ISILP', url: 'https://isilp.org', description: 'a private foundation' },
  builtBy: { name: 'Macro Tech Titan', url: 'https://macrotechtitan.com' },
  poweredBy: { name: 'Maximus Organic Systems Intelligence (OSI)', url: 'https://maximus.macrotechtitan.com' },
  citationPrefix: 'disclosureark.org',
  arkIdPrefix: 'DA',
  brand: { logo: '/icon.svg', accent: '#D9A441', background: '#05070D' },
  donateUrl: 'https://www.paypal.com/donate/?hosted_button_id=JHL5TE2Y6288J',
  sourceUrl: 'https://github.com/MacroTechTitan/disclosure-ark',
  contactEmail: 'info@isilp.org',
  kyc: 'didit',
  videoVault: true,
};

export default disclosureArk;
