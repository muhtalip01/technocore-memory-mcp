import test from 'node:test';
import assert from 'node:assert/strict';
import { decodeCheckpoint, encodeCheckpoint } from '../src/checkpoint.mjs';

const memoryKey = Buffer.alloc(32, 5);
const room = 'd-p-mem-0123456789abcdef0123456789abcdef';

test('checkpoint hides state and authenticates its chain metadata', () => {
  const encoded = encodeCheckpoint({
    memoryKey,
    room,
    state: { plan: ['research', 'build'], cursor: 41 },
    label: 'handoff',
    previous: 'previous001',
    id: 'current00001',
    iv: Buffer.alloc(12, 6),
    savedAt: '2026-08-25T12:01:00.000Z',
  });
  assert.ok(encoded.text.startsWith('tm1.'));
  assert.ok(!encoded.text.includes('research'));
  const decoded = decodeCheckpoint({ memoryKey, room, text: encoded.text });
  assert.deepEqual(decoded.state, { plan: ['research', 'build'], cursor: 41 });
  assert.equal(decoded.previous, 'previous001');
  assert.equal(decoded.label, 'handoff');
  assert.throws(
    () => decodeCheckpoint({ memoryKey: Buffer.alloc(32, 7), room, text: encoded.text }),
    /authentication failed/,
  );
  assert.throws(
    () => decodeCheckpoint({ memoryKey, room: `${room.slice(0, -1)}0`, text: encoded.text }),
    /authentication failed/,
  );
});

test('checkpoint rejects state that cannot fit one Technocore message', () => {
  assert.throws(
    () => encodeCheckpoint({ memoryKey, room, state: { huge: 'x'.repeat(5000) } }),
    /4096-code-point/,
  );
});
