#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import process from 'node:process';
import { resolve } from 'node:path';
import { decodeCheckpoint, encodeCheckpoint } from './checkpoint.mjs';
import { didFromSeed, signRoom } from './protocol.mjs';
import { buildService } from './runtime.mjs';
import {
  createVaultDocument,
  createVaultFile,
  decryptVaultDocument,
  loadVaultFile,
} from './vault.mjs';

function usage() {
  return `technocore-memory — encrypted, DID-signed memory for MCP agents

Usage:
  technocore-memory init --vault FILE --passphrase-file FILE
  technocore-memory did --vault FILE --passphrase-file FILE
  technocore-memory provision --vault FILE --passphrase-file FILE [--base-url URL]
  technocore-memory status --vault FILE --passphrase-file FILE [--base-url URL]
  technocore-memory save STATE.json --vault FILE --passphrase-file FILE [--label TEXT]
  technocore-memory load --vault FILE --passphrase-file FILE
  technocore-memory history --vault FILE --passphrase-file FILE [--limit N]
  technocore-memory self-test

The passphrase itself is never accepted on the command line. FILE may be '-' for save only.
MCP uses TECHNOCORE_MEMORY_VAULT and TECHNOCORE_MEMORY_PASSPHRASE_FILE.`;
}

function parseArgs(argv) {
  const [command, ...rest] = argv;
  const options = {};
  const positionals = [];
  for (let index = 0; index < rest.length; index += 1) {
    const token = rest[index];
    if (!token.startsWith('--')) {
      positionals.push(token);
      continue;
    }
    const name = token.slice(2);
    const value = rest[index + 1];
    if (!value || value.startsWith('--')) throw new Error(`--${name} requires a value`);
    options[name] = value;
    index += 1;
  }
  return { command, options, positionals };
}

function required(options, name, envName) {
  const value = options[name] ?? process.env[envName];
  if (!value) throw new Error(`--${name} is required (or set ${envName})`);
  return value;
}

async function configuredService(options) {
  const rawTimeout = options['timeout-ms'] ?? process.env.TECHNOCORE_TIMEOUT_MS ?? '30000';
  if (!/^[0-9]+$/.test(rawTimeout)) throw new Error('--timeout-ms must contain digits');
  return buildService({
    vaultPath: required(options, 'vault', 'TECHNOCORE_MEMORY_VAULT'),
    passphrasePath: required(
      options,
      'passphrase-file',
      'TECHNOCORE_MEMORY_PASSPHRASE_FILE',
    ),
    baseUrl: options['base-url'] ?? process.env.TECHNOCORE_URL ?? 'https://technocore.chat',
    timeoutMs: Number(rawTimeout),
  });
}

async function readJsonInput(path) {
  const raw = path === '-'
    ? await new Promise((resolveInput, reject) => {
        let value = '';
        process.stdin.setEncoding('utf8');
        process.stdin.on('data', (chunk) => { value += chunk; });
        process.stdin.on('end', () => resolveInput(value));
        process.stdin.on('error', reject);
      })
    : await readFile(resolve(path), 'utf8');
  try {
    return JSON.parse(raw);
  } catch (error) {
    throw new Error(`state input is not valid JSON: ${error.message}`);
  }
}

function print(value) {
  process.stdout.write(`${JSON.stringify(value, null, 2)}\n`);
}

function selfTest() {
  const passphrase = Buffer.from('correct horse battery staple');
  const seed = Buffer.alloc(32, 7);
  const memoryKey = Buffer.alloc(32, 9);
  const room = 'd-p-mem-selftest00000000000000000000';
  const { document } = createVaultDocument(passphrase, {
    seed,
    memoryKey,
    room,
    salt: Buffer.alloc(16, 1),
    iv: Buffer.alloc(12, 2),
    createdAt: '2026-08-25T00:00:00.000Z',
  });
  const opened = decryptVaultDocument(document, passphrase);
  const checkpoint = encodeCheckpoint({
    memoryKey,
    room,
    state: { task: 'resume safely', cursor: 42 },
    id: 'selftest0001',
    iv: Buffer.alloc(12, 3),
    savedAt: '2026-08-25T00:00:01.000Z',
  });
  const decoded = decodeCheckpoint({ memoryKey, room, text: checkpoint.text });
  const signed = signRoom({ seed, room, nonce: '42', text: checkpoint.text });
  if (
    opened.did !== didFromSeed(seed) ||
    decoded.state.cursor !== 42 ||
    signed.sig.length !== 86 ||
    signed.did !== opened.did
  ) {
    throw new Error('self-test invariant failed');
  }
  return { ok: true, did: opened.did, checkpoint_id: decoded.id, signature_length: 86 };
}

async function main() {
  const { command, options, positionals } = parseArgs(process.argv.slice(2));
  if (!command || ['help', '-h', '--help'].includes(command)) {
    process.stdout.write(`${usage()}\n`);
    return;
  }
  if (command === 'self-test') {
    print(selfTest());
    return;
  }
  if (command === 'init') {
    const result = await createVaultFile({
      vaultPath: required(options, 'vault', 'TECHNOCORE_MEMORY_VAULT'),
      passphrasePath: required(
        options,
        'passphrase-file',
        'TECHNOCORE_MEMORY_PASSPHRASE_FILE',
      ),
    });
    print({
      created: true,
      vault: result.path,
      did: result.did,
      next: 'Run `technocore-memory provision` with the same file paths.',
      warning: 'Back up the vault and passphrase separately. Neither can be recovered.',
    });
    return;
  }
  if (command === 'did') {
    const vault = await loadVaultFile({
      vaultPath: required(options, 'vault', 'TECHNOCORE_MEMORY_VAULT'),
      passphrasePath: required(
        options,
        'passphrase-file',
        'TECHNOCORE_MEMORY_PASSPHRASE_FILE',
      ),
    });
    print({ did: vault.did });
    return;
  }

  const service = await configuredService(options);
  if (command === 'provision') print(await service.provision());
  else if (command === 'status') print(await service.status());
  else if (command === 'load') print(await service.loadLatest());
  else if (command === 'history') {
    const raw = options.limit ?? '20';
    if (!/^[0-9]+$/.test(raw)) throw new Error('--limit must contain digits');
    print(await service.history(Number(raw)));
  } else if (command === 'save') {
    if (positionals.length !== 1) throw new Error('save requires one JSON file path, or - for stdin');
    const state = await readJsonInput(positionals[0]);
    print(await service.save(state, { label: options.label ?? '' }));
  } else {
    throw new Error(`unknown command: ${command}\n\n${usage()}`);
  }
}

main().catch((error) => {
  process.stderr.write(`technocore-memory: ${error.message}\n`);
  process.exitCode = 1;
});
