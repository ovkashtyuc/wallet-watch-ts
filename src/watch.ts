import { normalizeAddress } from './rpc.ts';
import type { RpcClient } from './rpc.ts';

export interface BalanceSample {
  address: string;
  balance: bigint;
  at: number;
}

export interface BalanceDelta {
  address: string;
  previous: bigint;
  current: bigint;
  delta: bigint;
  at: number;
}

export interface WatchOptions {
  intervalMs: number;
  signal?: AbortSignal;
  now?: () => number;
  once?: boolean;
  onDelta?: (delta: BalanceDelta) => void;
  onSample?: (sample: BalanceSample) => void;
}

export function computeDelta(previous: BalanceSample, current: BalanceSample): BalanceDelta | null {
  if (previous.address !== current.address) {
    throw new Error('cannot compare different addresses');
  }
  if (previous.balance === current.balance) {
    return null;
  }
  return {
    address: current.address,
    previous: previous.balance,
    current: current.balance,
    delta: current.balance - previous.balance,
    at: current.at,
  };
}

export function formatDelta(delta: BalanceDelta): string {
  const sign = delta.delta > 0n ? '+' : '';
  const stamp = new Date(delta.at).toISOString();
  return `${stamp} ${delta.address} ${delta.previous} -> ${delta.current} (${sign}${delta.delta})`;
}

export async function sampleBalances(
  client: RpcClient,
  addresses: string[],
  at = Date.now(),
  signal?: AbortSignal,
): Promise<BalanceSample[]> {
  return Promise.all(addresses.map(async (address) => {
    const normalized = normalizeAddress(address);
    return {
      address: normalized,
      balance: await client.getBalance(normalized, signal),
      at,
    };
  }));
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => {
      clearTimeout(timer);
      resolve();
    }, { once: true });
  });
}

export async function watchBalances(
  client: RpcClient,
  addresses: string[],
  options: WatchOptions,
): Promise<void> {
  const intervalMs = Math.max(50, Math.trunc(options.intervalMs));
  const now = options.now ?? Date.now;
  const onDelta = options.onDelta ?? ((delta) => console.log(formatDelta(delta)));
  const onSample = options.onSample;
  let previous: BalanceSample[] | null = null;

  while (!options.signal?.aborted) {
    let current: BalanceSample[];
    try {
      current = await sampleBalances(client, addresses, now(), options.signal);
    } catch (error) {
      if (options.signal?.aborted) {
        return;
      }
      throw error;
    }

    if (onSample) {
      for (const sample of current) {
        onSample(sample);
      }
    }

    if (previous) {
      for (const sample of current) {
        const old = previous.find((item) => item.address === sample.address);
        if (!old) {
          continue;
        }
        const delta = computeDelta(old, sample);
        if (delta) {
          onDelta(delta);
        }
      }
    }

    previous = current;
    if (options.once) {
      return;
    }
    await sleep(intervalMs, options.signal);
  }
}
