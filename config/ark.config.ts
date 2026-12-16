import type { ArkConfig } from './types.ts';
import disclosureArk from './disclosureark.ts';
import example from './example.ts';

export type { ArkConfig, ArkLink } from './types.ts';

/** Every Ark this repo ships. Add yours here (e.g. `'my-ark': myArk`). */
const CONFIGS: Record<string, ArkConfig> = { disclosureark: disclosureArk, example };

type Env = Record<string, string | undefined>;

/**
 * The running Ark's identity: the file named by ARK_CONFIG (default "disclosureark"), then any
 * of these environment variables on top: ARK_NAME, ARK_DOMAIN, ARK_OPERATOR, ARK_OPERATOR_URL,
 * ARK_CITATION_PREFIX, ARK_ACCENT, ARK_LOGO, ARK_DONATE_URL, ARK_CONTACT_EMAIL.
 */
export function loadArkConfig(env: Env = typeof process === 'undefined' ? {} : process.env): ArkConfig {
  const key = env.ARK_CONFIG ?? env.NEXT_PUBLIC_ARK_CONFIG ?? 'disclosureark';
  const base = CONFIGS[key];
  if (!base) throw new Error(`Unknown ARK_CONFIG "${key}". Known: ${Object.keys(CONFIGS).join(', ')}`);
  const v = (name: string) => {
    const value = env[name]?.trim();
    return value ? value : undefined;
  };
  return {
    ...base,
    name: v('ARK_NAME') ?? base.name,
    domain: v('ARK_DOMAIN') ?? base.domain,
    operator: {
      ...base.operator,
      name: v('ARK_OPERATOR') ?? base.operator.name,
      url: v('ARK_OPERATOR_URL') ?? base.operator.url,
    },
    citationPrefix: v('ARK_CITATION_PREFIX') ?? base.citationPrefix,
    brand: { ...base.brand, accent: v('ARK_ACCENT') ?? base.brand.accent, logo: v('ARK_LOGO') ?? base.brand.logo },
    donateUrl: v('ARK_DONATE_URL') ?? base.donateUrl,
    contactEmail: v('ARK_CONTACT_EMAIL') ?? base.contactEmail,
  };
}

export const arkConfig: ArkConfig = loadArkConfig();
export default arkConfig;
