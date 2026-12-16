import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadArkConfig } from './ark.config.ts';

test('defaults to Disclosure Ark', () => {
  const c = loadArkConfig({});
  assert.equal(c.name, 'Disclosure Ark');
  assert.equal(c.operator.name, 'ISILP');
  assert.equal(c.citationPrefix, 'disclosureark.org');
});

test('ARK_CONFIG selects another Ark and env vars override it', () => {
  const c = loadArkConfig({ ARK_CONFIG: 'example', ARK_NAME: 'Test Ark', ARK_OPERATOR_URL: 'https://test.example' });
  assert.equal(c.name, 'Test Ark');
  assert.equal(c.operator.name, 'Valley History Society');
  assert.equal(c.operator.url, 'https://test.example');
  assert.equal(c.builtBy, undefined);
});

test('an unknown ARK_CONFIG fails loudly', () => {
  assert.throws(() => loadArkConfig({ ARK_CONFIG: 'nope' }), /Unknown ARK_CONFIG/);
});
