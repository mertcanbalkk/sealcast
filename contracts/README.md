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
| `startUnboxing(codeBlock, shipmentId)` | buyer | Starts the unboxing recording for a parcel whose packing recording is finished. |
| `seal(id, index, hash, size)` | owner | Seals the next chunk. Index must be sequential. |
| `finish(id)` | owner | Closes the recording. |
| `getSeals(id)` / `getRecording(id)` | view | Used by the verify page. |
| `recordingByFirstHash(hash)` | view | Finds a recording from the uploaded file. |
