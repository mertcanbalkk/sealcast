# Sealcast contract

## Test
```bash
forge test
```

## Deploy to Monad testnet
Get test MON from the faucet (blitz.devnads.com or the Monad testnet faucet), then:

```bash
forge script script/Deploy.s.sol \
  --rpc-url monad_testnet \
  --private-key $PRIVATE_KEY \
  --broadcast
```

Never commit your private key. Keep it in a local `.env` file (already in `.gitignore`).

## Functions
| Function | Who | What |
|---|---|---|
| `start(codeBlock, packing)` | anyone | Starts a recording. `codeBlock` must be within the last 256 blocks. `packing=true` also creates a shipment id. |
| `startUnboxing(codeBlock, shipmentId)` | buyer | Starts the unboxing recording of a parcel whose packing recording is finished. The seller cannot unbox; a parcel opens once. |
| `seal(id, index, hash, size)` | owner | Seals the next chunk (emits `Sealed`). Index must be sequential. |
| `sealBatch(id, firstIndex, hashes, sizes)` | owner | Seals up to 32 queued chunks at once (after a network drop). |
| `finish(id)` | owner | Closes the recording. |
| `reportOutcome(shipmentId, damaged)` | buyer | After unboxing, reports intact/damaged once. Updates the seller record. |
| `getRecording(id)` / `getShipment(shipmentId)` / `sellers(addr)` | view | Used by the verify and shipment pages. |
| `recordingByFirstHash(hash)` | view | Finds a recording from its first chunk. |

Individual seals are **events** (`Sealed(id, index, hash, size)`), read with `eth_getLogs` from `startBlock`. Storage keeps only the chain head, seal count and total bytes.

## Measured gas (`forge test --isolate --gas-report`)
| Call | Gas |
|---|---|
| `start` | ~100,700 |
| `seal` | ~44,000–47,000 |
| `sealBatch` (3 chunks) | ~54,800 |
| `finish` | ~37,600 |

Monad charges by **gas limit**, so set the limit close to these values in the client.
