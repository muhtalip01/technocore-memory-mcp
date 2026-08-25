import { createServer } from 'node:http';

async function bodyOf(request) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  return Buffer.concat(chunks).toString('utf8');
}

function json(response, status, value) {
  response.writeHead(status, { 'content-type': 'application/json' });
  response.end(JSON.stringify(value));
}

export async function startMockTechnocore() {
  const state = {
    owners: new Map(),
    messages: new Map(),
    roomPostCount: 0,
    claimPostCount: 0,
    nextRoomBehavior: 'normal',
    staleFloor: null,
  };

  const server = createServer(async (request, response) => {
    const url = new URL(request.url, 'http://127.0.0.1');
    const parts = url.pathname.split('/').filter(Boolean).map(decodeURIComponent);

    if (parts[0] === 'kv' && parts[1] === 'room-owners' && parts.length === 3) {
      const room = parts[2];
      if (request.method === 'GET') {
        const owner = state.owners.get(room);
        if (!owner) {
          response.writeHead(404, { 'content-type': 'text/plain' });
          response.end('404 no note');
          return;
        }
        response.writeHead(200, { 'content-type': 'text/plain' });
        response.end(`# mock technocore\n\n${owner}`);
        return;
      }
      if (request.method === 'POST') {
        state.claimPostCount += 1;
        const payload = JSON.parse(await bodyOf(request));
        const current = state.owners.get(room);
        if (current) {
          response.writeHead(409, { 'content-type': 'text/plain' });
          response.end(`409 current ${current}`);
          return;
        }
        state.owners.set(room, payload.value);
        json(response, 200, { ns: 'room-owners', key: room, value: payload.value });
        return;
      }
    }

    if (parts[0] === 'r' && parts.length === 2) {
      const room = parts[1];
      const records = state.messages.get(room) ?? [];
      if (request.method === 'GET') {
        const since = Number(url.searchParams.get('since') ?? 0);
        const selected = records.filter((record) => record.seq > since).slice(-200);
        json(response, 200, {
          room,
          count: selected.length,
          first_seq: records[0]?.seq ?? 0,
          last_seq: records.at(-1)?.seq ?? 0,
          messages: selected,
        });
        return;
      }
      if (request.method === 'POST') {
        state.roomPostCount += 1;
        const payload = JSON.parse(await bodyOf(request));
        if (state.staleFloor !== null) {
          const floor = state.staleFloor;
          state.staleFloor = null;
          response.writeHead(400, { 'content-type': 'text/plain' });
          response.end(`400 nonce ${payload.nonce} is not greater than ${floor}`);
          return;
        }
        const behavior = state.nextRoomBehavior;
        state.nextRoomBehavior = 'normal';
        if (behavior === 'fail-before-store') {
          response.writeHead(503, { 'content-type': 'text/plain' });
          response.end('temporary failure before store');
          return;
        }
        const record = {
          seq: records.length + 1,
          ts: '2026-08-25T12:00:00Z',
          from: payload.did,
          text: payload.text,
          // Keep the literal as a string in mock state. The dedicated parser test covers
          // numeric 19-digit JSON from a real server without losing precision.
          nonce: payload.nonce,
        };
        records.push(record);
        state.messages.set(room, records);
        if (behavior === 'malformed-after-store') {
          response.writeHead(200, { 'content-type': 'text/plain' });
          response.end('edge returned a malformed success body');
          return;
        }
        if (behavior === 'fail-after-store') {
          response.writeHead(503, { 'content-type': 'text/plain' });
          response.end('temporary failure after store');
          return;
        }
        json(response, 200, { room, posted: record, messages: records });
        return;
      }
    }

    response.writeHead(404, { 'content-type': 'text/plain' });
    response.end('not found');
  });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  return {
    state,
    baseUrl: `http://127.0.0.1:${address.port}`,
    close: () => new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve()))),
  };
}
