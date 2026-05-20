# wallet-watch-ts

Polls a JSON-RPC endpoint for an address balance and prints a line when the value changes. The transport is a stub-compatible `eth_getBalance` call, so the watcher works against local fixtures or a development node.

```sh
node --experimental-strip-types src/cli.ts 0xabc --rpc http://localhost:8545 --interval 5000
```

Run the test suite with `npm test`.
