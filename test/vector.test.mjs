import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { decodeCheckpoint, encodeCheckpoint } from '../src/checkpoint.mjs';
import { didFromSeed, signRoom } from '../src/protocol.mjs';

test('committed tm1 vector is reproducible byte-for-byte', async () => {
  const vector = JSON.parse(
    await readFile(new URL('../vectors/tm1-v1.json', import.meta.url), 'utf8'),
  );
  const seed = Buffer.from(vector.seed_hex, 'hex');
  const memoryKey = Buffer.from(vector.memory_key_hex, 'hex');
  const encoded = encodeCheckpoint({
    memoryKey,
    room: vector.room,
    state: vector.state,
    label: vector.label,
    previous: vector.previous,
    id: vector.checkpoint_id,
    iv: Buffer.from(vector.iv_hex, 'hex'),
    savedAt: vector.saved_at,
  });
  assert.equal(didFromSeed(seed), vector.did);
  assert.equal(encoded.text, vector.checkpoint_text);
  const signed = signRoom({
    seed,
    room: vector.room,
    nonce: vector.nonce,
    text: encoded.text,
  });
  assert.equal(signed.sig, vector.signature);
  assert.deepEqual(
    decodeCheckpoint({ memoryKey, room: vector.room, text: encoded.text }).state,
    vector.state,
  );
});
