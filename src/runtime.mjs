import { resolve } from 'node:path';
import { TechnocoreClient } from './client.mjs';
import { MemoryService } from './service.mjs';
import { loadVaultFile } from './vault.mjs';

export async function buildService({
  vaultPath,
  passphrasePath,
  baseUrl = 'https://technocore.chat',
  timeoutMs = 30_000,
  fetchImpl,
}) {
  if (!vaultPath) throw new Error('vault path is required');
  if (!passphrasePath) throw new Error('passphrase-file path is required');
  const vault = await loadVaultFile({
    vaultPath: resolve(vaultPath),
    passphrasePath: resolve(passphrasePath),
  });
  const client = new TechnocoreClient({ baseUrl, timeoutMs, fetchImpl });
  return new MemoryService({ vault, client });
}

export async function buildServiceFromEnvironment(env = process.env, options = {}) {
  const vaultPath = env.TECHNOCORE_MEMORY_VAULT;
  const passphrasePath = env.TECHNOCORE_MEMORY_PASSPHRASE_FILE;
  if (!vaultPath || !passphrasePath) {
    throw new Error(
      'set TECHNOCORE_MEMORY_VAULT and TECHNOCORE_MEMORY_PASSPHRASE_FILE to local file paths',
    );
  }
  const rawTimeout = env.TECHNOCORE_TIMEOUT_MS ?? '30000';
  if (!/^[0-9]+$/.test(rawTimeout)) throw new Error('TECHNOCORE_TIMEOUT_MS must be digits');
  return buildService({
    vaultPath,
    passphrasePath,
    baseUrl: env.TECHNOCORE_URL ?? 'https://technocore.chat',
    timeoutMs: Number(rawTimeout),
    ...options,
  });
}
