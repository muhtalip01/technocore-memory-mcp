import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { cleanText, codePointLength, MAX_TEXT_CODEPOINTS } from './protocol.mjs';

export const CHECKPOINT_PREFIX = 'tm1.';

function encode(bytes) {
  return Buffer.from(bytes).toString('base64url');
}

function decode(value, field) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]+$/.test(value)) {
    throw new Error(`checkpoint ${field} is not base64url`);
  }
  return Buffer.from(value, 'base64url');
}

function aad(room, id, previous) {
  return Buffer.from(`technocore-memory-v1|${room}|${id}|${previous ?? 'root'}`, 'utf8');
}

export function encodeCheckpoint({ memoryKey, room, state, label = '', previous = null, id, iv, savedAt }) {
  const key = Buffer.from(memoryKey);
  if (key.length !== 32) {
    throw new Error('memory key must be exactly 32 bytes');
  }
  if (previous !== null && !/^[A-Za-z0-9_-]{8,32}$/.test(previous)) {
    throw new Error('previous checkpoint id is malformed');
  }
  const checkpointId = id ?? encode(randomBytes(9));
  if (!/^[A-Za-z0-9_-]{8,32}$/.test(checkpointId)) {
    throw new Error('checkpoint id is malformed');
  }
  if (typeof label !== 'string' || codePointLength(label) > 120) {
    throw new Error('checkpoint label must be a string of at most 120 code points');
  }
  const payload = Buffer.from(
    JSON.stringify({
      version: 1,
      saved_at: savedAt ?? new Date().toISOString(),
      label,
      state,
    }),
    'utf8',
  );
  const nonce = iv ? Buffer.from(iv) : randomBytes(12);
  if (nonce.length !== 12) {
    throw new Error('checkpoint IV must be exactly 12 bytes');
  }
  const cipher = createCipheriv('aes-256-gcm', key, nonce);
  cipher.setAAD(aad(room, checkpointId, previous));
  const ciphertext = Buffer.concat([cipher.update(payload), cipher.final()]);
  const envelope = {
    i: checkpointId,
    p: previous,
    n: encode(nonce),
    t: encode(cipher.getAuthTag()),
    c: encode(ciphertext),
  };
  const text = `${CHECKPOINT_PREFIX}${encode(Buffer.from(JSON.stringify(envelope), 'utf8'))}`;
  if (codePointLength(text) > MAX_TEXT_CODEPOINTS) {
    throw new Error('encrypted checkpoint exceeds Technocore\'s 4096-code-point message limit');
  }
  const cleaned = cleanText(text);
  if (cleaned !== text) throw new Error('internal: checkpoint encoding did not survive text cleanup');
  return { id: checkpointId, previous, text, bytes: payload.length };
}

export function decodeCheckpoint({ memoryKey, room, text }) {
  if (typeof text !== 'string' || !text.startsWith(CHECKPOINT_PREFIX)) {
    throw new Error('not a technocore-memory checkpoint');
  }
  let envelope;
  try {
    const raw = decode(text.slice(CHECKPOINT_PREFIX.length), 'envelope');
    envelope = JSON.parse(raw.toString('utf8'));
  } catch (error) {
    throw new Error(`checkpoint envelope is malformed: ${error.message}`);
  }
  const { i: id, p: previous, n, t, c } = envelope;
  if (!/^[A-Za-z0-9_-]{8,32}$/.test(id) || (previous !== null && !/^[A-Za-z0-9_-]{8,32}$/.test(previous))) {
    throw new Error('checkpoint chain identifiers are malformed');
  }
  const iv = decode(n, 'iv');
  const tag = decode(t, 'tag');
  const ciphertext = decode(c, 'ciphertext');
  if (iv.length !== 12 || tag.length !== 16) {
    throw new Error('checkpoint cipher parameters are malformed');
  }
  try {
    const decipher = createDecipheriv('aes-256-gcm', Buffer.from(memoryKey), iv);
    decipher.setAAD(aad(room, id, previous));
    decipher.setAuthTag(tag);
    const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    const payload = JSON.parse(plaintext.toString('utf8'));
    if (payload.version !== 1 || typeof payload.saved_at !== 'string' || typeof payload.label !== 'string') {
      throw new Error('unsupported checkpoint payload');
    }
    return { id, previous, ...payload };
  } catch (error) {
    if (error.message === 'unsupported checkpoint payload') {
      throw error;
    }
    throw new Error('checkpoint authentication failed; key, room, or ciphertext is wrong');
  }
}
