# wallet-watch-ts

Polls a JSON-RPC endpoint for an address balance and prints a line when the value changes. The transport is a stub-compatible `eth_getBalance` call, so the watcher works against local fixtures or a development node.

```sh
node --experimental-strip-types src/cli.ts 0xabc --rpc http://localhost:8545 --interval 5000
```

Use `--once` to print the current balance and exit. Exit code 2 indicates invalid arguments; RPC failures exit with 1. The implementation uses only Node built-ins and erasable TypeScript syntax.

The RPC surface is intentionally narrow: one `eth_getBalance` request per address per poll. It is not a production indexer or a replacement for a full node.

Run the test suite with `npm test`.
