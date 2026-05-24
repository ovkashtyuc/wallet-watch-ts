export type HexQuantity = `0x${string}`;

export interface RpcErrorPayload {
  code?: number;
  message?: string;
}

export interface RpcResponse {
  jsonrpc?: string;
  id?: number | string | null;
  result?: unknown;
  error?: RpcErrorPayload;
}

export interface RpcClient {
  getBalance(address: string, signal?: AbortSignal): Promise<bigint>;
}

export type FetchLike = (
  url: string,
  init?: {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
    signal?: AbortSignal;
  },
) => Promise<{
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
}>;

export class RpcError extends Error {
  code: number | undefined;

  constructor(message: string, code?: number) {
    super(message);
    this.name = 'RpcError';
    this.code = code;
  }
}

export function normalizeAddress(value: string): string {
  if (!/^0x[0-9a-fA-F]{1,64}$/.test(value)) {
    throw new RpcError(`invalid address: ${value}`);
  }
  return value.toLowerCase();
}

export function parseHexQuantity(value: unknown): bigint {
  if (typeof value !== 'string' || !/^0x[0-9a-fA-F]+$/.test(value)) {
    throw new RpcError('RPC result is not a hex quantity');
  }
  return BigInt(value);
}

export function createRpcClient(url: string, fetchImpl: FetchLike = fetch): RpcClient {
  let nextId = 1;

  return {
    async getBalance(address: string, signal?: AbortSignal): Promise<bigint> {
      const normalized = normalizeAddress(address);
      const id = nextId;
      nextId += 1;

      const response = await fetchImpl(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id,
          method: 'eth_getBalance',
          params: [normalized, 'latest'],
        }),
        signal,
      });

      if (!response.ok) {
        throw new RpcError(`RPC HTTP ${response.status}`);
      }

      const payload = (await response.json()) as RpcResponse;
      if (payload.error) {
        throw new RpcError(payload.error.message ?? 'RPC error', payload.error.code);
      }
      return parseHexQuantity(payload.result);
    },
  };
}
