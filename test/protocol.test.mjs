import test from 'node:test';
import assert from 'node:assert/strict';
import {
  base58btc,
  cleanText,
  didFromSeed,
  publicKeyBytes,
  signCanonical,
  signRoom,
  validateNonce,
} from '../src/protocol.mjs';

const RFC8032_SEED = Buffer.from(
  '9d61b19deffd5a60ba844af492ec2cc44449c5697b326919703bac031cae7f60',
  'hex',
);
const RFC8032_PUBLIC = 'd75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a';
const RFC8032_EMPTY_SIGNATURE =
  'e5564300c360ac729086e2cc806e828a84877f1eb8e5d974d873e06522490155' +
  '5fb8821590a33bacc61e39701cf9b46bd25bf5f0595bbe24655141438e7a100b';

test('Ed25519 seed import matches RFC 8032', () => {
  assert.equal(publicKeyBytes(RFC8032_SEED).toString('hex'), RFC8032_PUBLIC);
  assert.equal(
    Buffer.from(signCanonical(RFC8032_SEED, ''), 'base64url').toString('hex'),
    RFC8032_EMPTY_SIGNATURE,
  );
  assert.match(didFromSeed(RFC8032_SEED), /^did:key:z6Mk.{44}$/);
});

test('base58btc preserves leading zero bytes', () => {
  assert.equal(base58btc(Buffer.from([0, 0, 1])), '112');
  assert.equal(base58btc(Buffer.alloc(2)), '11');
});

test('Technocore sweep replaces all six categories, trims Zs only at edges', () => {
  const swept = cleanText(' \u0001a\u200bb\uE000c\u2028d\u2029e\u00a0 ');
  assert.equal(swept, 'a b c d e');
  assert.equal(cleanText('a\u00a0b'), 'a\u00a0b');
  assert.equal(cleanText('\u00a0a\u00a0'), 'a');
  assert.equal(cleanText('a\uD800b'), 'a b');
  assert.throws(() => cleanText('\u200b\u0001'), /nothing visible/);
});

test('room signing covers swept text and enforces ASCII nonce grammar', () => {
  const first = signRoom({ seed: RFC8032_SEED, room: 'd-demo', nonce: '7', text: ' a\u200bb ' });
  const second = signRoom({ seed: RFC8032_SEED, room: 'd-demo', nonce: '7', text: 'a b' });
  assert.equal(first.text, 'a b');
  assert.equal(first.sig, second.sig);
  assert.equal(first.sig.length, 86);
  for (const bad of ['٠١', '-1', '1.0', '', '1'.repeat(20)]) {
    assert.throws(() => validateNonce(bad), /ASCII digits/);
  }
});
