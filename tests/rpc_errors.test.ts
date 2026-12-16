import test from 'node:test';
import assert from 'node:assert/strict';
import { createRpcClient, parseHexQuantity, RpcError } from '../src/rpc.ts';

test('rejects malformed hex quantities', () => {
  assert.throws(() => parseHexQuantity('0xzz'), RpcError);
  assert.throws(() => parseHexQuantity(null), RpcError);
});

test('surfaces http failures', async () => {
  const client = createRpcClient('http://stub', async () => ({
    ok: false,
    status: 503,
    json: async () => ({}),
  }));
  await assert.rejects(() => client.getBalance('0xabc'), /HTTP 503/);
});

test('rejects malformed rpc payloads', async () => {
  const client = createRpcClient('http://stub', async () => ({
    ok: true,
    status: 200,
    json: async () => ({ result: 'not-hex' }),
  }));
  await assert.rejects(() => client.getBalance('0xabc'), /hex quantity/);
});
