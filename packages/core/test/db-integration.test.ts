/**
 * Cross-checks the TypeScript hash-chain code against the live database.
 * Runs when DATABASE_URL points at a local Supabase (CI starts one); skipped otherwise.
 */
import { describe, expect, it } from 'vitest';
import pg from 'pg';
import { canonicalJson, type Json } from '../src/canonical-json';
import { accessLogPayload, auditLogPayload, verifyChain, type AccessLogRow, type AuditLogRow } from '../src/hash-chain';

const url = process.env.DATABASE_URL;

describe.skipIf(!url)('database parity', () => {
  it('canonical JSON matches app.canonical_json byte for byte', async () => {
    const c = new pg.Client({ connectionString: url });
    await c.connect();
    try {
      const samples: Json[] = [
        { z: 1, a: { y: [1, 2, { b: 'x', a: null }] }, 'é': 'ünïcødé', Z: true },
        'tab\tnewline\nquote"backslash\\ctrl\u0007',
        [],
        {},
        { emoji: '🛸', '': '' },
      ];
      for (const s of samples) {
        const { rows } = await c.query('select app.canonical_json($1::jsonb) as t', [JSON.stringify(s)]);
        expect(rows[0].t).toBe(canonicalJson(s));
      }
    } finally {
      await c.end();
    }
  });

  it('the access_log and audit_log chains written by Postgres verify in TypeScript', async () => {
    const c = new pg.Client({ connectionString: url });
    await c.connect();
    try {
      await c.query('begin');
      const uid = '00000000-0000-0000-0000-0000000000ee';
      await c.query(`insert into auth.users (id, email) values ($1, 'chain@test.local')`, [uid]);
      await c.query(`update public.profiles set kyc_status = 'approved' where user_id = $1`, [uid]);
      await c.query(`select set_config('request.jwt.claims', $1, true)`, [
        JSON.stringify({ sub: uid, role: 'authenticated', aal: 'aal1', amr: [{ method: 'password' }] }),
      ]);
      await c.query(`select set_config('request.headers', $1, true)`, [
        JSON.stringify({ 'x-forwarded-for': '203.0.113.7, 10.0.0.1', 'user-agent': 'parity-test' }),
      ]);
      await c.query('set local role authenticated');
      for (const q of ['roswell', 'naval "tic tac"', 'ünïcødé 🛸']) {
        await c.query(`select public.log_access('search', null, $1::jsonb)`, [JSON.stringify({ q })]);
      }
      await c.query('reset role');
      await c.query(`select set_config('request.jwt.claims', '', true)`);

      const access = await c.query<AccessLogRow>(
        `select id, to_json(at) #>> '{}' as at, user_id, record_id, action::text as action, host(ip) as ip, ua, meta,
                encode(prev_hash, 'hex') as prev_hash, encode(row_hash, 'hex') as row_hash
           from public.access_log order by id`,
      );
      expect(access.rows.length).toBeGreaterThanOrEqual(3);
      expect(access.rows.at(-1)?.ip).toBe('203.0.113.7');
      expect(verifyChain(access.rows, accessLogPayload)).toMatchObject({ ok: true });

      const audit = await c.query<AuditLogRow>(
        `select id, to_json(at) #>> '{}' as at, actor_id, action, target_table, target_id, reason, meta,
                encode(prev_hash, 'hex') as prev_hash, encode(row_hash, 'hex') as row_hash
           from public.audit_log order by id`,
      );
      expect(audit.rows.length).toBeGreaterThanOrEqual(1);
      expect(verifyChain(audit.rows, auditLogPayload)).toMatchObject({ ok: true });
    } finally {
      await c.query('rollback').catch(() => undefined);
      await c.end();
    }
  });
});
