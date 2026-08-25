import {
  createPrivateKey,
  createPublicKey,
  sign as ed25519Sign,
} from 'node:crypto';

export const NAME_PATTERN = /^[a-z0-9][a-z0-9_-]{0,47}$/;
export const NONCE_PATTERN = /^[0-9]{1,19}$/;
export const DID_PATTERN = /^did:key:z6Mk[1-9A-HJ-NP-Za-km-z]{44}$/;
export const SIGNATURE_PATTERN = /^[A-Za-z0-9_-]{86}$/;
export const MAX_TEXT_CODEPOINTS = 4096;
export const INVISIBLE_PATTERN = /[\p{Cc}\p{Cf}\p{Cs}\p{Co}\p{Zl}\p{Zp}]/gu;

const BASE58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const ED25519_MULTICODEC = Buffer.from([0xed, 0x01]);
const PKCS8_SEED_PREFIX = Buffer.from('302e020100300506032b657004220420', 'hex');
const SPKI_PUBLIC_PREFIX = Buffer.from('302a300506032b6570032100', 'hex');

export function codePointLength(value) {
  return Array.from(value).length;
}

export function cleanText(value, limit = MAX_TEXT_CODEPOINTS) {
  if (typeof value !== 'string') {
    throw new TypeError('text must be a string');
  }
  const cleaned = value.replace(INVISIBLE_PATTERN, ' ').trim();
  if (!cleaned) {
    throw new Error('nothing visible remains after the Technocore single-line sweep');
  }
  const length = codePointLength(cleaned);
  if (length > limit) {
    throw new Error(`cleaned text is ${length} code points; Technocore allows ${limit}`);
  }
  return cleaned;
}

export function validateName(name, field = 'name') {
  if (typeof name !== 'string' || !NAME_PATTERN.test(name)) {
    throw new Error(`${field} must match ${NAME_PATTERN}`);
  }
  return name;
}

export function validateNonce(nonce) {
  const value = String(nonce);
  if (!NONCE_PATTERN.test(value)) {
    throw new Error('nonce must contain 1-19 ASCII digits');
  }
  return value;
}

export function privateKeyFromSeed(seed) {
  const bytes = Buffer.from(seed);
  if (bytes.length !== 32) {
    throw new Error('Ed25519 seed must be exactly 32 bytes');
  }
  return createPrivateKey({
    key: Buffer.concat([PKCS8_SEED_PREFIX, bytes]),
    format: 'der',
    type: 'pkcs8',
  });
}

export function publicKeyBytes(seed) {
  const der = createPublicKey(privateKeyFromSeed(seed)).export({
    format: 'der',
    type: 'spki',
  });
  if (!Buffer.from(der).subarray(0, SPKI_PUBLIC_PREFIX.length).equals(SPKI_PUBLIC_PREFIX)) {
    throw new Error('runtime returned an unexpected Ed25519 public-key encoding');
  }
  return Buffer.from(der).subarray(SPKI_PUBLIC_PREFIX.length);
}

export function base58btc(bytes) {
  const input = Buffer.from(bytes);
  let leadingZeroes = 0;
  while (leadingZeroes < input.length && input[leadingZeroes] === 0) {
    leadingZeroes += 1;
  }

  let number = input.length ? BigInt(`0x${input.toString('hex') || '0'}`) : 0n;
  let encoded = '';
  while (number > 0n) {
    const remainder = Number(number % 58n);
    encoded = BASE58[remainder] + encoded;
    number /= 58n;
  }
  return '1'.repeat(leadingZeroes) + encoded;
}

export function didFromSeed(seed) {
  const fingerprint = `z${base58btc(Buffer.concat([ED25519_MULTICODEC, publicKeyBytes(seed)]))}`;
  if (fingerprint.length !== 48 || !fingerprint.startsWith('z6Mk')) {
    throw new Error(`unexpected Ed25519 multibase fingerprint: ${fingerprint}`);
  }
  return `did:key:${fingerprint}`;
}

export function signCanonical(seed, canonical) {
  const signature = ed25519Sign(null, Buffer.from(canonical, 'utf8'), privateKeyFromSeed(seed));
  const encoded = signature.toString('base64url');
  if (!SIGNATURE_PATTERN.test(encoded)) {
    throw new Error('runtime returned an unexpected Ed25519 signature encoding');
  }
  return encoded;
}

export function signRoom({ seed, room, nonce, text }) {
  validateName(room, 'room');
  const checkedNonce = validateNonce(nonce);
  const cleaned = cleanText(text);
  return {
    did: didFromSeed(seed),
    nonce: checkedNonce,
    text: cleaned,
    sig: signCanonical(seed, `${room}|${checkedNonce}|${cleaned}`),
  };
}

export function signNote({ seed, namespace, key, nonce, value }) {
  validateName(namespace, 'namespace');
  validateName(key, 'key');
  const checkedNonce = validateNonce(nonce);
  const cleaned = cleanText(value, 8192);
  return {
    did: didFromSeed(seed),
    nonce: checkedNonce,
    value: cleaned,
    sig: signCanonical(seed, `${namespace}|${key}|${checkedNonce}|${cleaned}`),
  };
}

let lastGeneratedNonce = 0n;

export function nextNonce(floor = 0n, now = Date.now()) {
  const floorValue = BigInt(floor);
  const clockValue = BigInt(now);
  const value = [floorValue + 1n, lastGeneratedNonce + 1n, clockValue].reduce(
    (greatest, candidate) => (candidate > greatest ? candidate : greatest),
    1n,
  );
  if (value > 9_999_999_999_999_999_999n) {
    throw new Error('nonce would exceed Technocore\'s 19-digit limit');
  }
  lastGeneratedNonce = value;
  return value.toString();
}
