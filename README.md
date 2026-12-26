<img src="public/assets/logo-mark.png" alt="" width="72">

# Lansford

**A new purpose for your yield.**

Compare USDG vaults on Robinhood Chain, convert the yield you have earned into credits, and spend those credits on AI within limits you set.

[Website](https://lansford.live) · [Feature status](https://lansford.live/status) · [Proof and limits](https://lansford.live/proof) · [X](https://x.com/Lansfordlive)

> **Beta software. The contracts have not been independently audited.** Principal in a vault can lose value. Read [`contracts/Lansford.sol`](contracts/Lansford.sol) and the [proof page](https://lansford.live/proof) before you deposit anything.

## How it works

1. **Compare vaults.** Rates, fees, collateral and withdrawal liquidity come from the public Morpho API. Missing values stay missing.
2. **Deposit USDG.** Each wallet gets its own account contract, which only that wallet can control. Principal stays in the vault and carries its risks.
3. **Convert yield.** Only value above your cost basis can be converted. The contract rejects anything more.
4. **Set limits.** An Agent Card is a separate API key with a daily limit and an optional total budget. You can pause or revoke it.
5. **Use AI.** Each request reserves credits first, then settles at the final cost.

## What is in this repository

| Path | Contents |
| --- | --- |
| `contracts/` | Per-owner ERC-4626 account, account factory and payment router (Solidity 0.8.30) |
| `artifacts/` | Compiled ABI and bytecode |
| `server/` | HTTP API, SQLite credit ledger, vault data, AI, media and GPU adapters |
| `web/` | React and Three.js interface |
| `scripts/` | Build, checks, contract deployment, yield rehearsal and operator tools |
| `tests/` | Contract, ledger, API and provider tests. Test doubles exist only here |
| `content/` | Feature status, page metadata and release notes |

## Status

| Feature | Status on lansford.live, 26 December 2026 |
| --- | --- |
| Vault comparison | Live |
| Wallet sign-in, AI vault explanations, yield to credits, direct funding | Beta |
| AI chat and API, image generation, Agent Cards | Beta |
| Video, voice and 3D generation | Built, not open |
| GPU sessions | Built, not open |
| Borrow and supply | Not built |

The [status page](https://lansford.live/status) is the current source. In `content/status.json` a built feature can read `Planned`: the server shows it as Beta only after the operator has configured and opened it. A fresh install therefore starts with every paid feature closed.

## Contracts on Robinhood Chain (4663)

| Item | Link |
| --- | --- |
| Yield account factory | [`0x8eba098e28b8036541804040f92474de283d5ab6`](https://robinhoodchain.blockscout.com/address/0x8eba098e28b8036541804040f92474de283d5ab6) |
| First real yield conversion | [transaction](https://robinhoodchain.blockscout.com/tx/0xee0affe248b5714ca0ba1ca7566e2b621ad097237477a980f662760d2dcec159) |
| Full withdrawal | [transaction](https://robinhoodchain.blockscout.com/tx/0x721bce30b103a142506d01e306e2d77e23610b00237a51001ce2e4f8b48e4773) |

These transactions were our own small test. They do not show what a deposit will earn or that a vault cannot lose value.

The official $LANS address is published on [lansford.live/token](https://lansford.live/token). Check it there before you trust any token called Lansford.

## Run it locally

You need Node.js 24 or newer on Linux, macOS or WSL.

```bash
npm ci
cp .env.example .env
npm run build
npm run check
npm start
```

Open http://localhost:3194. Without keys you can browse the interface and read public vault data. Paid features stay closed, and no AI output, balance or GPU is simulated.

## API

Create an Agent Card on the website and use its key as a bearer token. The chat endpoint accepts OpenAI-style, non-streaming requests. Use a model ID returned by `/v1/models`.

```bash
curl https://lansford.live/v1/chat/completions \
  -H "Authorization: Bearer $LANSFORD_KEY" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: my-request-0001" \
  -d '{"model":"MODEL_ID","messages":[{"role":"user","content":"Hello"}],"max_tokens":200}'
```

Streaming and tool calls are not supported. Limits and errors are described in the [developer guide](https://lansford.live/developers).

## Configuration

All settings are listed in [`.env.example`](.env.example). Keep the filled-in `.env` on your server only.

- `content/models.json` is empty on purpose. Add the models and service prices you want to offer, or point `MODELS_FILE` to a private copy.
- Behind Nginx, forward the visitor address with `proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;`. Set `TRUSTED_PROXY_HOPS` to the number of proxies in front of the app.
- Run one server process per database. Restoring an old database while payments are open can replay or lose credits.

### Operator tools

`activate.mjs`, `deploy.mjs` and `rehearse.mjs` read `/project/lansford/shared/.env` by default. Pass `--env /path/to/.env` to use another file.

```bash
node scripts/activate.mjs status --env .env
node scripts/activate.mjs test chat --env .env     # real provider request, throwaway database
node scripts/activate.mjs open chat --env .env     # refused until the test has passed
read -rs KEY; printf '%s' "$KEY" | node scripts/activate.mjs set-key fal --env .env; unset KEY
```

`test-wallet 0x...` lets one wallet try a configured feature before it opens to everyone.

### Provider reconciliation

A request with an unknown outcome keeps its credits on hold. List these with `node --env-file=.env scripts/pending.mjs`. After you have reviewed the provider's final record, settle one with `scripts/reconcile.mjs`, started the same way.

### Contract deployment

```bash
npm run contracts:compile
node scripts/deploy.mjs --only vault --dry-run --env .env
```

A dry run sends nothing. `--confirm-mainnet` spends gas and deploys. The treasury, asset and vault addresses cannot be changed after deployment, so review them first.

## Security

Please do not open a public issue for a vulnerability. Message [@Lansfordlive](https://x.com/Lansfordlive) first. Never send anyone a private key or seed phrase.

## License

The code is released under the [MIT License](LICENSE). The Lansford name, logos and artwork, the USDG logo and the Geist fonts are not covered by it. See [NOTICE.md](NOTICE.md).

Lansford uses Morpho, InferHub, fal.ai and Vast.ai. This does not imply a partnership with or endorsement by any of them, or by Robinhood.
