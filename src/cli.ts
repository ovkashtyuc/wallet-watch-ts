#!/usr/bin/env node
import { pathToFileURL } from 'node:url';
import { createRpcClient, normalizeAddress, RpcError } from './rpc.ts';
import { formatDelta, watchBalances } from './watch.ts';

export interface CliOptions {
  address: string;
  rpc: string;
  intervalMs: number;
  once: boolean;
}

export class UsageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UsageError';
  }
}

export class HelpRequested extends Error {
  constructor() {
    super('help');
    this.name = 'HelpRequested';
  }
}

export function usage(): string {
  return [
    'usage: wwatch <address> [--rpc <url>] [--interval <ms>] [--once]',
    '',
    '  --rpc       JSON-RPC endpoint (default: http://localhost:8545)',
    '  --interval  polling interval in milliseconds (default: 5000)',
    '  --once      print the current balance and exit',
  ].join('\n');
}

export function parseArgs(argv: string[]): CliOptions {
  let address: string | undefined;
  let rpc = 'http://localhost:8545';
  let intervalMs = 5000;
  let once = false;

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--help' || arg === '-h') {
      throw new HelpRequested();
    }
    if (arg === '--rpc') {
      const value = argv[index + 1];
      if (!value) {
        throw new UsageError('--rpc requires a URL');
      }
      rpc = value;
      index += 1;
      continue;
    }
    if (arg === '--interval') {
      const value = argv[index + 1];
      if (!value) {
        throw new UsageError('--interval requires a number');
      }
      intervalMs = Number(value);
      index += 1;
      continue;
    }
    if (arg === '--once') {
      once = true;
      continue;
    }
    if (arg.startsWith('-')) {
      throw new UsageError(`unknown flag: ${arg}`);
    }
    if (address) {
      throw new UsageError(`unexpected argument: ${arg}`);
    }
    address = arg;
  }

  if (!address) {
    throw new UsageError('missing address');
  }
  if (!Number.isInteger(intervalMs) || intervalMs < 50) {
    throw new UsageError('interval must be an integer >= 50');
  }
  try {
    new URL(rpc);
  } catch {
    throw new UsageError(`invalid RPC URL: ${rpc}`);
  }
  return { address: normalizeAddress(address), rpc, intervalMs, once };
}

export async function main(argv = process.argv.slice(2)): Promise<number> {
  let options: CliOptions;
  try {
    options = parseArgs(argv);
  } catch (error) {
    if (error instanceof HelpRequested) {
      console.log(usage());
      return 0;
    }
    if (error instanceof UsageError) {
      console.error(error.message);
      console.error(usage());
      return 2;
    }
    throw error;
  }

  const client = createRpcClient(options.rpc);
  const controller = new AbortController();
  const stop = () => controller.abort();
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);

  try {
    await watchBalances(client, [options.address], {
      intervalMs: options.intervalMs,
      signal: controller.signal,
      once: options.once,
      onSample: options.once
        ? (sample) => console.log(`${sample.address} ${sample.balance}`)
        : undefined,
      onDelta: (delta) => console.log(formatDelta(delta)),
    });
    return 0;
  } catch (error) {
    if (error instanceof RpcError) {
      console.error(`rpc error: ${error.message}`);
      return 1;
    }
    console.error(error instanceof Error ? error.message : String(error));
    return 1;
  } finally {
    process.removeListener('SIGINT', stop);
    process.removeListener('SIGTERM', stop);
  }
}

const entry = process.argv[1];
if (entry && import.meta.url === pathToFileURL(entry).href) {
  main().then((code) => {
    process.exitCode = code;
  }).catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
