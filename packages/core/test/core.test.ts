import { describe, expect, it } from 'vitest';
import { canonicalJson } from '../src/canonical-json';
import { GENESIS_HASH, chainHash, verifyChain, accessLogPayload, type AccessLogRow } from '../src/hash-chain';
import { formatArkId, parseArkId, isArkId } from '../src/ark-id';
import { shortCitation, fullCitation, collectionCitation } from '../src/citation';
import { signDiditBody, verifyDiditSignature, parseDiditWebhook, mapDiditStatus } from '../src/didit';
import { sessionStrength, sessionSatisfiesRole } from '../src/roles';

describe('canonicalJson', () => {
  it('sorts keys by byte order and strips whitespace', () => {
    expect(canonicalJson({ b: 1, a: [true, null, 'x'], A: { z: 1, y: 2 } })).toBe('{"A":{"y":2,"z":1},"a":[true,null,"x"],"b":1}');
  });
  it('escapes like Postgres', () => {
    expect(canonicalJson('line\n"q"\\\u0001é')).toBe('"line\\n\\"q\\"\\\\\\u0001é"');
  });
});

describe('Ark IDs', () => {
  it('formats and parses', () => {
    expect(formatArkId('JDOE', 142)).toBe('DA-JDOE-000142');
    expect(formatArkId('JDOE', 1234567)).toBe('DA-JDOE-1234567');
    expect(parseArkId('DA-JDOE-000142')).toEqual({ archiveCode: 'JDOE', seq: 142 });
    expect(isArkId('DA-jdoe-000142')).toBe(false);
    expect(() => formatArkId('J', 1)).toThrow();
  });
});

describe('citations (SPEC §6)', () => {
  const rec = {
    arkId: 'DA-JDOE-000142',
    originalFilename: 'memo 1977-03-14.pdf',
    title: null,
    recordDate: '1977-03-14',
    recordDatePrecision: 'day' as const,
    archiveName: 'Jane Doe Archive',
    folderDisplayPath: 'FOIA/1977',
    researcherPublicName: 'Jane Doe',
  };
  it('short form', () => {
    expect(shortCitation(rec)).toBe('disclosureark.org / Jane Doe Archive / memo 1977-03-14.pdf');
  });
  it('full form, falling back to the filename for the title', () => {
    expect(fullCitation(rec, new Date('2026-12-12T10:00:00Z'))).toBe(
      'Jane Doe (1977). "memo 1977-03-14.pdf." Jane Doe Archive, FOIA/1977. Disclosure Ark, ISILP. ' +
        'Ark ID DA-JDOE-000142. https://disclosureark.org/r/DA-JDOE-000142. Accessed 2026-12-12.',
    );
  });
  it('uses n.d. when the record date is unknown', () => {
    expect(fullCitation({ ...rec, title: 'Memo', recordDatePrecision: 'unknown' }, new Date('2026-12-12'))).toMatch(
      /^Jane Doe \(n\.d\.\)\. "Memo\."/,
    );
  });
  it('collection form', () => {
    expect(collectionCitation({ title: 'Roswell 1947', slug: 'roswell-1947' })).toEqual({
      text: 'disclosureark.org / Collections / Roswell 1947',
      url: 'https://disclosureark.org/c/roswell-1947',
    });
  });
});

describe('hash chain', () => {
  const mk = (id: number, prev: string, meta = {}): AccessLogRow => {
    const row: AccessLogRow = {
      id, at: '2026-12-12T10:00:00.123+00:00', user_id: null, record_id: null,
      action: 'view', ip: '203.0.113.9', ua: 'test', meta, prev_hash: prev, row_hash: '',
    };
    row.row_hash = chainHash(prev, accessLogPayload(row));
    return row;
  };
  it('verifies and detects tampering', () => {
    const a = mk(1, GENESIS_HASH);
    const b = mk(2, a.row_hash);
    expect(verifyChain([a, b], accessLogPayload).ok).toBe(true);
    const tampered = { ...b, meta: { edited: true } };
    expect(verifyChain([a, tampered], accessLogPayload)).toMatchObject({ ok: false, firstBadId: 2 });
  });
});

describe('Didit webhook', () => {
  const secret = 'test-secret-not-real';
  const body = JSON.stringify({
    session_id: 'sess-1', status: 'Approved', vendor_data: '00000000-0000-0000-0000-00000000000b',
    decision: { id_verification: { issuing_state: 'gbr' } },
  });
  it('accepts a correct signature and rejects others', () => {
    const now = 1_800_000_000;
    const sig = signDiditBody(body, secret);
    expect(verifyDiditSignature({ rawBody: body, signature: sig, timestamp: String(now), secret, nowSeconds: now })).toEqual({ ok: true });
    expect(verifyDiditSignature({ rawBody: body + ' ', signature: sig, timestamp: String(now), secret, nowSeconds: now }).ok).toBe(false);
    expect(verifyDiditSignature({ rawBody: body, signature: sig, timestamp: String(now - 900), secret, nowSeconds: now }).ok).toBe(false);
    expect(verifyDiditSignature({ rawBody: body, signature: 'zz', timestamp: String(now), secret, nowSeconds: now }).ok).toBe(false);
  });
  it('parses the decision', () => {
    expect(parseDiditWebhook(JSON.parse(body))).toEqual({
      sessionId: 'sess-1', userId: '00000000-0000-0000-0000-00000000000b', status: 'approved', country: 'GBR',
    });
    expect(parseDiditWebhook({ session_id: 'x', status: 'Approved', vendor_data: 'not-a-uuid' })).toBeNull();
    expect(mapDiditStatus('In Review')).toBe('review');
  });
});

describe('session strength', () => {
  it('maps amr to what each role needs', () => {
    expect(sessionStrength([{ method: 'passkey' }], 'aal1')).toBe('passkey');
    expect(sessionStrength([{ method: 'password' }, { method: 'totp' }], 'aal2')).toBe('totp');
    expect(sessionSatisfiesRole('researcher', 'totp')).toBe(true);
    expect(sessionSatisfiesRole('admin', 'totp')).toBe(false);
    expect(sessionSatisfiesRole('member', 'basic')).toBe(true);
    // Task C: admin and keyholder need a passkey AND a TOTP step-up.
    expect(sessionSatisfiesRole('keyholder', 'passkey', [{ method: 'passkey' }], 'aal1')).toBe(false);
    expect(sessionSatisfiesRole('keyholder', 'passkey', [{ method: 'passkey' }, { method: 'totp' }], 'aal2')).toBe(true);
    expect(sessionSatisfiesRole('admin', 'totp', [{ method: 'magiclink' }, { method: 'totp' }], 'aal2')).toBe(false);
    expect(sessionSatisfiesRole('curator', 'passkey', [{ method: 'passkey' }], 'aal1')).toBe(true);
  });
});
