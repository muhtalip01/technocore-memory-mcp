import test from 'node:test';
import assert from 'node:assert/strict';
import { TechnocoreClient } from '../src/client.mjs';
import { didFromSeed } from '../src/protocol.mjs';
import { MemoryService } from '../src/service.mjs';
import { startMockTechnocore } from './helpers.mjs';

const vault = {
  seed: Buffer.alloc(32, 10),
  memoryKey: Buffer.alloc(32, 11),
  room: 'd-p-mem-fedcba9876543210fedcba9876543210',
};
vault.did = didFromSeed(vault.seed);

test('service provisions, saves an encrypted chain, and loads only decrypted state', async (t) => {
  const mock = await startMockTechnocore();
  t.after(mock.close);
  const client = new TechnocoreClient({ baseUrl: mock.baseUrl });
  const service = new MemoryService({ vault, client });

  assert.equal((await service.status()).provisioned, false);
  assert.equal((await service.provision()).provisioned, true);
  const first = await service.save({ cursor: 1, next: 'inspect faucet spec' }, { label: 'start' });
  const second = await service.save({ cursor: 2, next: 'wait for official task' }, { label: 'handoff' });
  assert.equal(second.previous_checkpoint_id, first.checkpoint_id);

  const raw = mock.state.messages.get(vault.room).map((record) => record.text).join('\n');
  assert.doesNotMatch(raw, /inspect faucet|wait for official/);
  const loaded = await service.loadLatest();
  assert.deepEqual(loaded.state, { cursor: 2, next: 'wait for official task' });
  assert.equal(loaded.branch_heads.length, 1);
  assert.equal((await service.history()).checkpoints.length, 2);
});

test('service refuses writes before ownership provisioning', async (t) => {
  const mock = await startMockTechnocore();
  t.after(mock.close);
  const service = new MemoryService({
    vault,
    client: new TechnocoreClient({ baseUrl: mock.baseUrl }),
  });
  await assert.rejects(service.save({ cursor: 1 }), /not provisioned/);
  assert.equal(mock.state.roomPostCount, 0);
});
