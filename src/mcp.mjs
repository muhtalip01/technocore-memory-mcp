#!/usr/bin/env node
import { createInterface } from 'node:readline';
import { createMcpDispatcher } from './mcp-protocol.mjs';
import { buildServiceFromEnvironment } from './runtime.mjs';

const dispatch = createMcpDispatcher(() => buildServiceFromEnvironment());
const lines = createInterface({ input: process.stdin, crlfDelay: Infinity });

for await (const line of lines) {
  if (!line.trim()) continue;
  let message;
  try {
    message = JSON.parse(line);
  } catch (error) {
    process.stdout.write(`${JSON.stringify({
      jsonrpc: '2.0',
      id: null,
      error: { code: -32700, message: `parse error: ${error.message}` },
    })}\n`);
    continue;
  }
  try {
    const reply = await dispatch(message);
    if (reply !== null) process.stdout.write(`${JSON.stringify(reply)}\n`);
  } catch (error) {
    const id = Object.hasOwn(message, 'id') ? message.id : null;
    process.stdout.write(`${JSON.stringify({
      jsonrpc: '2.0',
      id,
      error: { code: -32603, message: `internal error: ${error.message}` },
    })}\n`);
  }
}
