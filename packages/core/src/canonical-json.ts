/**
 * Canonical JSON, byte-for-byte identical to `app.canonical_json(jsonb)` in
 * supabase/migrations/20261212000100_foundation.sql:
 *   - object keys sorted by UTF-8 byte order, no whitespace
 *   - strings escaped as JSON (Postgres and JSON.stringify agree for valid UTF-8)
 *   - numbers in their JSON text form (keep hash payloads to integers to avoid 1.50 vs 1.5)
 */
export type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

const utf8 = new TextEncoder();

function compareUtf8(a: string, b: string): number {
  const x = utf8.encode(a);
  const y = utf8.encode(b);
  const n = Math.min(x.length, y.length);
  for (let i = 0; i < n; i++) {
    if (x[i] !== y[i]) return (x[i] as number) - (y[i] as number);
  }
  return x.length - y.length;
}

export function canonicalJson(value: Json | undefined): string {
  if (value === null || value === undefined) return 'null';
  if (Array.isArray(value)) return `[${value.map((v) => canonicalJson(v)).join(',')}]`;
  switch (typeof value) {
    case 'string':
      return JSON.stringify(value);
    case 'boolean':
      return value ? 'true' : 'false';
    case 'number':
      if (!Number.isFinite(value)) throw new Error('canonicalJson: non-finite number');
      return JSON.stringify(value);
    case 'object': {
      const keys = Object.keys(value).sort(compareUtf8);
      return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(value[k])}`).join(',')}}`;
    }
    default:
      throw new Error(`canonicalJson: unsupported type ${typeof value}`);
  }
}
