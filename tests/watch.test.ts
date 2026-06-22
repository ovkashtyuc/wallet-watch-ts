import test from 'node:test';
import assert from 'node:assert/strict';
import { createRpcClient, normalizeAddress, parseHexQuantity, RpcError } from '../src/rpc.ts';
import { computeDelta, formatDelta, sampleBalances } from '../src/watch.ts';
import { parseArgs, usage, UsageError, HelpRequested } from '../src/cli.ts';

test('normalizeAddress lowercases and validates', () => {
  assert.equal(normalizeAddress('0xABC'), '0xabc');
  assert.throws(() => normalizeAddress('abc'), RpcError);
});

test('parseHexQuantity converts hex', () => {
  assert.equal(parseHexQuantity('0x2a'), 42n);
  assert.throws(() => parseHexQuantity('42'), RpcError);
});

test('rpc client sends eth_getBalance', async () => {
  let body: unknown;
  const client = createRpcClient('http://stub', async (url, init) => {
    assert.equal(url, 'http://stub');
    body = JSON.parse(init?.body ?? '{}');
    return {
      ok: true,
      status: 200,
      json: async () => ({ jsonrpc: '2.0', id: 1, result: '0x2a' }),
    };
  });

  const balance = await client.getBalance('0xABC');
  assert.equal(balance, 42n);
  assert.deepEqual(body, {
    jsonrpc: '2.0',
    id: 1,
    method: 'eth_getBalance',
    params: ['0xabc', 'latest'],
  });
});

test('rpc client surfaces rpc errors', async () => {
  const client = createRpcClient('http://stub', async () => ({
    ok: true,
    status: 200,
    json: async () => ({ error: { code: -32000, message: 'boom' } }),
  }));
  await assert.rejects(() => client.getBalance('0xabc'), /boom/);
});

test('computeDelta returns null for equal balances', () => {
  const sample = { address: '0xabc', balance: 1n, at: 10 };
  assert.equal(computeDelta(sample, { ...sample, at: 20 }), null);
});

test('computeDelta and formatDelta report change', () => {
  const delta = computeDelta(
    { address: '0xabc', balance: 10n, at: 1 },
    { address: '0xabc', balance: 15n, at: 2 },
  );
  if (!delta) {
    throw new Error('expected delta');
  }
  assert.equal(delta.delta, 5n);
  assert.match(formatDelta(delta), /\+5/);
});

test('sampleBalances normalizes and reads all addresses', async () => {
  const seen: string[] = [];
  const client = {
    async getBalance(address: string) {
      seen.push(address);
      return address === '0xabc' ? 1n : 2n;
    },
  };
  const samples = await sampleBalances(client, ['0xABC', '0xdef'], 100);
  assert.deepEqual(seen, ['0xabc', '0xdef']);
  assert.equal(samples[0]?.balance, 1n);
  assert.equal(samples[1]?.at, 100);
});

test('parseArgs accepts defaults and flags', () => {
  const options = parseArgs(['0xABC']);
  assert.equal(options.address, '0xabc');
  assert.equal(options.rpc, 'http://localhost:8545');
  assert.equal(options.intervalMs, 5000);
  assert.equal(options.once, false);

  const custom = parseArgs(['0xabc', '--rpc', 'http://localhost:9545', '--interval', '250', '--once']);
  assert.equal(custom.rpc, 'http://localhost:9545');
  assert.equal(custom.intervalMs, 250);
  assert.equal(custom.once, true);
});

test('parseArgs rejects bad interval and help', () => {
  assert.throws(() => parseArgs(['0xabc', '--interval', '10']), UsageError);
  assert.throws(() => parseArgs(['--help']), HelpRequested);
  assert.match(usage(), /wwatch/);
});
