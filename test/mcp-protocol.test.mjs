import test from 'node:test';
import assert from 'node:assert/strict';
import { createMcpDispatcher } from '../src/mcp-protocol.mjs';

function fakeService() {
  return {
    status: async () => ({ did: 'did:key:z6MkFake', provisioned: true }),
    loadLatest: async () => ({ found: true, state: { cursor: 9 } }),
    history: async (limit) => ({ checkpoints: [{ limit }] }),
    save: async (state, options) => ({ checkpoint_id: 'saved0001', state, ...options }),
  };
}

test('MCP advertises effect annotations and never asks the model for secrets', async () => {
  const dispatch = createMcpDispatcher(fakeService);
  const reply = await dispatch({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} });
  const tools = reply.result.tools;
  assert.equal(tools.find((tool) => tool.name === 'save_memory').annotations.readOnlyHint, false);
  assert.equal(tools.find((tool) => tool.name === 'load_memory').annotations.readOnlyHint, true);
  const schemas = JSON.stringify(tools.map((tool) => tool.inputSchema)).toLowerCase();
  assert.doesNotMatch(schemas, /passphrase|private.?key|seed|room/);
});

test('MCP saves parsed JSON, rejects unknown arguments, and ignores notifications', async () => {
  const dispatch = createMcpDispatcher(fakeService);
  const saved = await dispatch({
    jsonrpc: '2.0',
    id: 'save-1',
    method: 'tools/call',
    params: {
      name: 'save_memory',
      arguments: { state_json: '{"cursor":10}', label: 'handoff' },
    },
  });
  assert.equal(saved.result.isError, false);
  assert.deepEqual(saved.result.structuredContent.state, { cursor: 10 });

  const bad = await dispatch({
    jsonrpc: '2.0',
    id: 2,
    method: 'tools/call',
    params: { name: 'memory_status', arguments: { surprise: true } },
  });
  assert.equal(bad.error.code, -32602);
  assert.equal(await dispatch({ jsonrpc: '2.0', method: 'notifications/initialized' }), null);
});
