import { DID_PATTERN, nextNonce, signNote, signRoom, validateName } from './protocol.mjs';

export class TechnocoreError extends Error {
  constructor(message, details = {}) {
    super(message);
    this.name = 'TechnocoreError';
    Object.assign(this, details);
  }
}

function safeBaseUrl(value) {
  const url = new URL(value);
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && local)) {
    throw new Error('Technocore base URL must use HTTPS (HTTP is allowed only for localhost tests)');
  }
  url.pathname = url.pathname.replace(/\/+$/, '');
  url.search = '';
  url.hash = '';
  return url;
}

function extractNonceFloor(body) {
  const patterns = [
    /not greater than\s+([0-9]{1,19})/i,
    /last(?: accepted| used)?(?: nonce)?[^0-9]{0,24}([0-9]{1,19})/i,
  ];
  for (const pattern of patterns) {
    const match = pattern.exec(body);
    if (match) return BigInt(match[1]);
  }
  return null;
}

function extractDid(body) {
  return body.match(/did:key:z6Mk[1-9A-HJ-NP-Za-km-z]{44}/)?.[0] ?? null;
}

function responseSummary(body) {
  return body.replace(/\s+/g, ' ').trim().slice(0, 300) || '(empty response)';
}

// JSON.parse rounds a legal 19-digit Technocore nonce before a caller can inspect it.
// Rewrite only numeric values whose parsed object key is exactly "nonce". This small
// tokenizer observes JSON string escaping, so message text containing \"nonce\":123 is
// left untouched rather than becoming a second interpretation of untrusted content.
export function parseTechnocoreJson(source) {
  let output = '';
  let index = 0;
  while (index < source.length) {
    if (source[index] !== '"') {
      output += source[index];
      index += 1;
      continue;
    }
    const start = index;
    index += 1;
    let escaped = false;
    while (index < source.length) {
      const character = source[index];
      index += 1;
      if (escaped) {
        escaped = false;
      } else if (character === '\\') {
        escaped = true;
      } else if (character === '"') {
        break;
      }
    }
    const token = source.slice(start, index);
    output += token;
    let key;
    try {
      key = JSON.parse(token);
    } catch {
      continue;
    }
    let cursor = index;
    while (/\s/.test(source[cursor] ?? '')) cursor += 1;
    if (key !== 'nonce' || source[cursor] !== ':') continue;
    output += source.slice(index, cursor + 1);
    cursor += 1;
    const whitespaceStart = cursor;
    while (/\s/.test(source[cursor] ?? '')) cursor += 1;
    output += source.slice(whitespaceStart, cursor);
    const numberStart = cursor;
    while (/[0-9]/.test(source[cursor] ?? '')) cursor += 1;
    if (cursor === numberStart) {
      index = cursor;
      continue;
    }
    output += JSON.stringify(source.slice(numberStart, cursor));
    index = cursor;
  }
  return JSON.parse(output);
}

export class TechnocoreClient {
  constructor({ baseUrl = 'https://technocore.chat', timeoutMs = 30_000, fetchImpl = globalThis.fetch } = {}) {
    if (typeof fetchImpl !== 'function') throw new Error('a fetch implementation is required');
    if (!Number.isInteger(timeoutMs) || timeoutMs < 100 || timeoutMs > 300_000) {
      throw new Error('timeoutMs must be an integer between 100 and 300000');
    }
    this.baseUrl = safeBaseUrl(baseUrl);
    this.timeoutMs = timeoutMs;
    this.fetch = fetchImpl;
  }

  url(path) {
    return new URL(path, `${this.baseUrl.href.replace(/\/$/, '')}/`);
  }

  async request(path, options = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(new Error('request timed out')), this.timeoutMs);
    try {
      const response = await this.fetch(this.url(path), {
        ...options,
        signal: controller.signal,
        headers: {
          accept: 'application/json, text/plain;q=0.9',
          ...(options.body ? { 'content-type': 'application/json' } : {}),
          ...options.headers,
        },
      });
      const body = await response.text();
      return { status: response.status, ok: response.ok, body, headers: response.headers };
    } catch (cause) {
      throw new TechnocoreError(`Technocore request failed: ${cause.message}`, {
        kind: 'network',
        outcome: options.method === 'POST' ? 'unknown' : 'not-written',
        cause,
      });
    } finally {
      clearTimeout(timer);
    }
  }

  async readRoom(room, { since = 0, limit = 200 } = {}) {
    validateName(room, 'room');
    if (!Number.isSafeInteger(since) || since < 0) throw new Error('since must be a non-negative safe integer');
    if (!Number.isInteger(limit) || limit < 1 || limit > 200) throw new Error('limit must be 1-200');
    const response = await this.request(
      `/r/${encodeURIComponent(room)}?format=json&since=${since}&limit=${limit}`,
    );
    if (!response.ok) {
      throw new TechnocoreError(`room read failed (${response.status}): ${responseSummary(response.body)}`, {
        kind: 'http',
        status: response.status,
        outcome: 'not-written',
      });
    }
    try {
      const parsed = parseTechnocoreJson(response.body);
      if (!Array.isArray(parsed.messages)) throw new Error('messages is not an array');
      return parsed;
    } catch (cause) {
      throw new TechnocoreError(`room read returned malformed JSON: ${cause.message}`, {
        kind: 'parse',
        outcome: 'not-written',
        cause,
      });
    }
  }

  async readOwner(room) {
    validateName(room, 'room');
    const response = await this.request(`/kv/room-owners/${encodeURIComponent(room)}`);
    if (response.status === 404) return null;
    if (!response.ok) {
      throw new TechnocoreError(`owner read failed (${response.status}): ${responseSummary(response.body)}`, {
        kind: 'http',
        status: response.status,
        outcome: 'not-written',
      });
    }
    const did = extractDid(response.body);
    if (!did || !DID_PATTERN.test(did)) {
      throw new TechnocoreError('owner read returned no valid Ed25519 did:key', {
        kind: 'parse',
        outcome: 'not-written',
      });
    }
    return did;
  }

  async reconcileRoomRecord({ room, did, nonce, text }) {
    try {
      const view = await this.readRoom(room, { limit: 200 });
      return (
        view.messages.find(
          (record) =>
            record?.from === did && String(record?.nonce) === String(nonce) && record?.text === text,
        ) ?? null
      );
    } catch {
      return null;
    }
  }

  async postSignedRoom({ seed, room, text, nonce = null }) {
    const automatic = nonce === null;
    let floor = 0n;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const selectedNonce = automatic ? nextNonce(floor) : String(nonce);
      const signed = signRoom({ seed, room, nonce: selectedNonce, text });
      let response;
      try {
        response = await this.request(`/r/${encodeURIComponent(room)}?format=json`, {
          method: 'POST',
          body: JSON.stringify(signed),
        });
      } catch (error) {
        const found = await this.reconcileRoomRecord({ room, ...signed });
        if (found) return { record: found, nonce: selectedNonce, reconciled: true };
        throw new TechnocoreError(
          'signed write outcome is unknown; it was not found in the latest 200 records and was not replayed',
          { kind: error.kind ?? 'network', outcome: 'unknown', cause: error },
        );
      }

      if (response.ok) {
        try {
          const parsed = parseTechnocoreJson(response.body);
          if (parsed.posted?.from === signed.did && String(parsed.posted?.nonce) === selectedNonce) {
            return { record: parsed.posted, nonce: selectedNonce, reconciled: false };
          }
        } catch {
          // A write may have landed even when an edge returns a malformed success body.
        }
        const found = await this.reconcileRoomRecord({ room, ...signed });
        if (found) return { record: found, nonce: selectedNonce, reconciled: true };
        throw new TechnocoreError(
          'signed write returned success but no exact receipt could be verified; outcome is unknown',
          { kind: 'parse', status: response.status, outcome: 'unknown' },
        );
      }

      const staleFloor = automatic && [400, 403].includes(response.status)
        ? extractNonceFloor(response.body)
        : null;
      if (staleFloor !== null && attempt === 0) {
        floor = staleFloor;
        continue;
      }
      if (response.status >= 500) {
        const found = await this.reconcileRoomRecord({ room, ...signed });
        if (found) return { record: found, nonce: selectedNonce, reconciled: true };
        throw new TechnocoreError(
          `signed write returned ${response.status}; no exact record was found and it was not replayed`,
          { kind: 'http', status: response.status, outcome: 'unknown' },
        );
      }
      throw new TechnocoreError(
        `signed write refused (${response.status}): ${responseSummary(response.body)}`,
        { kind: 'http', status: response.status, outcome: 'not-written' },
      );
    }
    throw new Error('internal: nonce retry loop exhausted');
  }

  async provisionOwnedRoom({ seed, room, did }) {
    const current = await this.readOwner(room);
    if (current === did) return { did, alreadyProvisioned: true, reconciled: false };
    if (current !== null) {
      throw new TechnocoreError('memory room is already owned by a different DID', {
        kind: 'conflict',
        status: 409,
        outcome: 'not-written',
      });
    }

    let floor = 0n;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const selectedNonce = nextNonce(floor);
      const signed = signNote({
        seed,
        namespace: 'room-owners',
        key: room,
        nonce: selectedNonce,
        value: did,
      });
      let response;
      try {
        response = await this.request(`/kv/room-owners/${encodeURIComponent(room)}?format=json`, {
          method: 'POST',
          body: JSON.stringify({ ...signed, if_absent: true }),
        });
      } catch (error) {
        const owner = await this.readOwner(room).catch(() => null);
        if (owner === did) return { did, alreadyProvisioned: false, reconciled: true };
        throw new TechnocoreError(
          'room claim outcome is unknown; ownership was not confirmed and the signed claim was not replayed',
          { kind: error.kind ?? 'network', outcome: 'unknown', cause: error },
        );
      }

      if (response.ok || response.status === 409 || response.status >= 500) {
        const owner = await this.readOwner(room).catch(() => null);
        if (owner === did) {
          return {
            did,
            alreadyProvisioned: response.status === 409,
            reconciled: !response.ok,
          };
        }
        if (response.status === 409 && owner !== null) {
          throw new TechnocoreError('memory room claim lost to a different DID', {
            kind: 'conflict',
            status: 409,
            outcome: 'not-written',
          });
        }
        if (response.status >= 500 || response.ok) {
          throw new TechnocoreError(
            'room claim receipt could not be verified; outcome is unknown and it was not replayed',
            { kind: 'http', status: response.status, outcome: 'unknown' },
          );
        }
      }

      const staleFloor = [400, 403].includes(response.status) ? extractNonceFloor(response.body) : null;
      if (staleFloor !== null && attempt === 0) {
        floor = staleFloor;
        continue;
      }
      throw new TechnocoreError(
        `room claim refused (${response.status}): ${responseSummary(response.body)}`,
        { kind: 'http', status: response.status, outcome: 'not-written' },
      );
    }
    throw new Error('internal: claim nonce retry loop exhausted');
  }
}
