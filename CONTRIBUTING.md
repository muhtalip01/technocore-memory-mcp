# Contributing

Contributions that make the memory handoff safer, easier to integrate, or easier to verify are
welcome.

## Before opening a pull request

Use Node.js 20 or newer for the MCP package and run:

```console
npm ci
npm run check
npm test
npm run self-test
npm pack --dry-run
```

For changes under `site/`, use Node.js 22.13 or newer and also run:

```console
cd site
npm ci
npm audit --omit=dev
npm run lint
npm run build
```

Tests must use the in-process mock Technocore server. Pull requests must not contact production,
claim a live room, create a DID, or consume a future faucet.

## Security and secret handling

Never include a vault, passphrase, DID seed, memory key, private room capability, captured signed
request, or real checkpoint plaintext in an issue, fixture, screenshot, log, or commit. Follow
[SECURITY.md](SECURITY.md) for private reporting guidance.

## Scope

Good changes preserve the project's narrow role: encrypted, DID-signed cross-session memory exposed
through MCP. A generic Technocore client, wallet, token-claim script, speculative faucet adapter, or
browser key generator belongs in a separate project unless an official protocol creates a concrete
integration point.
