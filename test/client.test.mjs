import test from 'node:test';
import assert from 'node:assert/strict';
import { TechnocoreClient, parseTechnocoreJson } from '../src/client.mjs';
import { didFromSeed } from '../src/protocol.mjs';
import { startMockTechnocore } from './helpers.mjs';

const seed = Buffer.alloc(32, 8);
const did = didFromSeed(seed);
const room = 'd-p-mem-0123456789abcdef0123456789abcdef';

test('Technocore JSON parser preserves 19-digit nonces without rewriting message text', () => {
  const parsed = parseTechnocoreJson(
    '{"messages":[{"nonce":9223372036854775807,"text":"say \\"nonce\\":123 literally"}],"nonce":"7"}',
  );
  assert.equal(parsed.messages[0].nonce, '9223372036854775807');
  assert.equal(parsed.messages[0].text, 'say "nonce":123 literally');
  assert.equal(parsed.nonce, '7');
});

test('client provisions an owned private room once', async (t) => {
  const mock = await startMockTechnocore();
  t.after(mock.close);
  const client = new TechnocoreClient({ baseUrl: mock.baseUrl });
  const first = await client.provisionOwnedRoom({ seed, did, room });
  const second = await client.provisionOwnedRoom({ seed, did, room });
  assert.equal(first.alreadyProvisioned, false);
  assert.equal(second.alreadyProvisioned, true);
  assert.equal(mock.state.claimPostCount, 1);
  assert.equal(mock.state.owners.get(room), did);
});

test('client retries only a clear stale nonce and re-signs above the floor', async (t) => {
  const mock = await startMockTechnocore();
  t.after(mock.close);
  mock.state.owners.set(room, did);
  mock.state.staleFloor = 9_000_000_000_000_000_000n.toString();
  const client = new TechnocoreClient({ baseUrl: mock.baseUrl });
  const result = await client.postSignedRoom({ seed, room, text: 'checkpoint' });
  assert.equal(mock.state.roomPostCount, 2);
  assert.equal(BigInt(result.nonce), 9_000_000_000_000_000_001n);
  assert.equal(mock.state.messages.get(room).length, 1);
});

test('client reconciles malformed/5xx responses after a write lands', async (t) => {
  const mock = await startMockTechnocore();
  t.after(mock.close);
  mock.state.owners.set(room, did);
  const client = new TechnocoreClient({ baseUrl: mock.baseUrl });

  mock.state.nextRoomBehavior = 'malformed-after-store';
  const malformed = await client.postSignedRoom({ seed, room, text: 'first' });
  assert.equal(malformed.reconciled, true);

  mock.state.nextRoomBehavior = 'fail-after-store';
  const failed = await client.postSignedRoom({ seed, room, text: 'second' });
  assert.equal(failed.reconciled, true);
  assert.equal(mock.state.roomPostCount, 2);
  assert.equal(mock.state.messages.get(room).length, 2);
});

test('client never blindly replays an ambiguous failed write', async (t) => {
  const mock = await startMockTechnocore();
  t.after(mock.close);
  mock.state.owners.set(room, did);
  mock.state.nextRoomBehavior = 'fail-before-store';
  const client = new TechnocoreClient({ baseUrl: mock.baseUrl });
  await assert.rejects(
    client.postSignedRoom({ seed, room, text: 'do not replay' }),
    (error) => error.outcome === 'unknown' && /not replayed/.test(error.message),
  );
  assert.equal(mock.state.roomPostCount, 1);
  assert.equal(mock.state.messages.get(room)?.length ?? 0, 0);
});
