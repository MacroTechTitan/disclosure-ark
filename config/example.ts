import type { ArkConfig } from './types.ts';

/**
 * Starting point for your own Ark. Copy to config/my-ark.ts, change every value, and set
 * ARK_CONFIG=my-ark (see config/ark.config.ts). Nothing in a running Ark should say Disclosure Ark.
 */
const example: ArkConfig = {
  name: 'Valley Historical Ark',
  domain: 'valleyark.org',
  tagline: 'our history, kept',
  description: 'A permanent archive of local history, kept exactly as it was given.',
  operator: { name: 'Valley History Society', url: 'https://valleyhistory.org', description: 'a historical society' },
  citationPrefix: 'valleyark.org',
  arkIdPrefix: 'VHA',
  brand: { logo: '/icon.svg', accent: '#B8862B', background: '#0B0B0F' },
  donateUrl: 'https://valleyhistory.org/give',
  sourceUrl: 'https://github.com/MacroTechTitan/disclosure-ark',
  contactEmail: 'archive@valleyhistory.org',
  kyc: 'off',
  videoVault: false,
};

export default example;
