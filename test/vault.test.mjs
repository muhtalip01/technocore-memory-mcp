import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  createVaultDocument,
  createVaultFile,
  decryptVaultDocument,
  loadVaultFile,
} from '../src/vault.mjs';

const passphrase = Buffer.from('a sufficiently long test passphrase');
const options = {
  seed: Buffer.alloc(32, 1),
  memoryKey: Buffer.alloc(32, 2),
  room: 'd-p-mem-0123456789abcdef0123456789abcdef',
  salt: Buffer.alloc(16, 3),
  iv: Buffer.alloc(12, 4),
  createdAt: '2026-08-25T12:00:00.000Z',
};

test('vault encrypts both secrets and binds public DID and room as AAD', () => {
  const { document, public: publicIdentity } = createVaultDocument(passphrase, options);
  const serialized = JSON.stringify(document);
  assert.ok(!serialized.includes(Buffer.alloc(32, 1).toString('base64url')));
  assert.ok(!serialized.includes(Buffer.alloc(32, 2).toString('base64url')));
  const opened = decryptVaultDocument(document, passphrase);
  assert.equal(opened.did, publicIdentity.did);
  assert.equal(opened.room, options.room);
  assert.deepEqual(opened.seed, options.seed);
  assert.deepEqual(opened.memoryKey, options.memoryKey);

  const changed = structuredClone(document);
  changed.public.room = 'd-p-mem-fedcba9876543210fedcba9876543210';
  assert.throws(() => decryptVaultDocument(changed, passphrase), /could not be decrypted/);
  assert.throws(
    () => decryptVaultDocument(document, Buffer.from('wrong passphrase but long enough')),
    /could not be decrypted/,
  );
});

test('vault file creation refuses overwrite and round-trips through passphrase file', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'technocore-memory-vault-'));
  const vaultPath = join(directory, 'identity.vault.json');
  const passphrasePath = join(directory, 'passphrase.txt');
  await writeFile(passphrasePath, `${passphrase.toString()}\n`, { mode: 0o600 });

  const created = await createVaultFile({ vaultPath, passphrasePath, ...options });
  assert.equal(created.path, vaultPath);
  const loaded = await loadVaultFile({ vaultPath, passphrasePath });
  assert.equal(loaded.did, created.did);
  assert.deepEqual(loaded.seed, options.seed);
  await assert.rejects(
    createVaultFile({ vaultPath, passphrasePath, ...options }),
    /EEXIST/,
  );
  assert.equal((await stat(vaultPath)).isFile(), true);
  assert.doesNotMatch(await readFile(vaultPath, 'utf8'), /a sufficiently long test passphrase/);
});
