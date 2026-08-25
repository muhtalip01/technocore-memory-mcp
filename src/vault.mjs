import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  scryptSync,
} from 'node:crypto';
import { chmod, mkdir, open, readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { didFromSeed, validateName } from './protocol.mjs';

const VERSION = 1;
const KDF = Object.freeze({ name: 'scrypt', N: 16384, r: 8, p: 1 });
const CIPHER = 'aes-256-gcm';

function encode(bytes) {
  return Buffer.from(bytes).toString('base64url');
}

function decode(value, field) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]+$/.test(value)) {
    throw new Error(`vault ${field} is not base64url`);
  }
  return Buffer.from(value, 'base64url');
}

function associatedData(did, room) {
  return Buffer.from(`technocore-memory-vault-v1|${did}|${room}`, 'utf8');
}

function deriveKey(passphrase, salt, params = KDF) {
  if (!Buffer.isBuffer(passphrase) || passphrase.length < 12) {
    throw new Error('passphrase must be at least 12 bytes');
  }
  if (
    params?.name !== 'scrypt' ||
    params.N !== KDF.N ||
    params.r !== KDF.r ||
    params.p !== KDF.p
  ) {
    throw new Error('unsupported vault KDF parameters');
  }
  return scryptSync(passphrase, salt, 32, {
    N: params.N,
    r: params.r,
    p: params.p,
    maxmem: 64 * 1024 * 1024,
  });
}

export async function readPassphraseFile(path) {
  const raw = await readFile(resolve(path));
  let passphrase = Buffer.from(raw);
  if (passphrase.subarray(-2).equals(Buffer.from('\r\n'))) {
    passphrase = passphrase.subarray(0, -2);
  } else if (passphrase.subarray(-1).equals(Buffer.from('\n'))) {
    passphrase = passphrase.subarray(0, -1);
  }
  if (passphrase.length < 12) {
    throw new Error('passphrase file must contain at least 12 bytes before its final newline');
  }
  return passphrase;
}

export function createVaultDocument(passphrase, options = {}) {
  const seed = options.seed ? Buffer.from(options.seed) : randomBytes(32);
  const memoryKey = options.memoryKey ? Buffer.from(options.memoryKey) : randomBytes(32);
  if (seed.length !== 32 || memoryKey.length !== 32) {
    throw new Error('seed and memory key must each be 32 bytes');
  }
  const room = options.room ?? `d-p-mem-${randomBytes(16).toString('hex')}`;
  validateName(room, 'memory room');
  if (!room.startsWith('d-p-')) {
    throw new Error('memory room must compose the ownable d- and unlisted p- classes');
  }
  const did = didFromSeed(seed);
  const createdAt = options.createdAt ?? new Date().toISOString();
  const plaintext = Buffer.from(
    JSON.stringify({
      version: VERSION,
      seed: encode(seed),
      memory_key: encode(memoryKey),
      room,
      created_at: createdAt,
    }),
    'utf8',
  );
  const salt = options.salt ? Buffer.from(options.salt) : randomBytes(16);
  const iv = options.iv ? Buffer.from(options.iv) : randomBytes(12);
  if (salt.length !== 16 || iv.length !== 12) {
    throw new Error('vault salt must be 16 bytes and IV must be 12 bytes');
  }
  const key = deriveKey(Buffer.from(passphrase), salt);
  const cipher = createCipheriv(CIPHER, key, iv);
  cipher.setAAD(associatedData(did, room));
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();

  return {
    document: {
      version: VERSION,
      public: { did, room, created_at: createdAt },
      kdf: { ...KDF, salt: encode(salt) },
      cipher: {
        name: CIPHER,
        iv: encode(iv),
        tag: encode(tag),
        data: encode(ciphertext),
      },
    },
    public: { did, room, created_at: createdAt },
  };
}

export function decryptVaultDocument(document, passphrase) {
  if (!document || document.version !== VERSION) {
    throw new Error('unsupported or malformed vault version');
  }
  const did = document.public?.did;
  const room = document.public?.room;
  validateName(room, 'vault room');
  const salt = decode(document.kdf?.salt, 'salt');
  const iv = decode(document.cipher?.iv, 'iv');
  const tag = decode(document.cipher?.tag, 'tag');
  const ciphertext = decode(document.cipher?.data, 'data');
  if (document.cipher?.name !== CIPHER || salt.length !== 16 || iv.length !== 12 || tag.length !== 16) {
    throw new Error('unsupported or malformed vault cipher parameters');
  }

  try {
    const key = deriveKey(Buffer.from(passphrase), salt, document.kdf);
    const decipher = createDecipheriv(CIPHER, key, iv);
    decipher.setAAD(associatedData(did, room));
    decipher.setAuthTag(tag);
    const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    const secret = JSON.parse(plaintext.toString('utf8'));
    const seed = decode(secret.seed, 'seed');
    const memoryKey = decode(secret.memory_key, 'memory key');
    if (seed.length !== 32 || memoryKey.length !== 32 || secret.room !== room) {
      throw new Error('vault secret payload is inconsistent');
    }
    if (didFromSeed(seed) !== did) {
      throw new Error('vault public DID does not match its encrypted seed');
    }
    return {
      seed,
      memoryKey,
      did,
      room,
      createdAt: secret.created_at,
    };
  } catch (error) {
    if (error.message?.startsWith('vault ') || error.message?.startsWith('unsupported')) {
      throw error;
    }
    throw new Error('vault could not be decrypted; passphrase or file integrity is wrong');
  }
}

export async function createVaultFile({ vaultPath, passphrasePath, ...options }) {
  const target = resolve(vaultPath);
  const passphrase = await readPassphraseFile(passphrasePath);
  const { document, public: publicIdentity } = createVaultDocument(passphrase, options);
  await mkdir(dirname(target), { recursive: true });
  const handle = await open(target, 'wx', 0o600);
  try {
    await handle.writeFile(`${JSON.stringify(document, null, 2)}\n`, 'utf8');
  } finally {
    await handle.close();
  }
  await chmod(target, 0o600).catch(() => {});
  return { path: target, ...publicIdentity };
}

export async function loadVaultFile({ vaultPath, passphrasePath }) {
  const [raw, passphrase] = await Promise.all([
    readFile(resolve(vaultPath), 'utf8'),
    readPassphraseFile(passphrasePath),
  ]);
  let document;
  try {
    document = JSON.parse(raw);
  } catch {
    throw new Error('vault file is not valid JSON');
  }
  return decryptVaultDocument(document, passphrase);
}
