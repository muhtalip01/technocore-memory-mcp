# Research notes — 25 August 2026

The repository scope was chosen after checking the official X timeline, the live Technocore docs,
the official GitHub issue/PR queue, and current community repositories.

## Official signals

1. A unique DID plus useful Technocore work is the explicit request:
   <https://x.com/flop_labs/status/2091830155270672521>.
2. “Integrated into various agentic workflows” is the clearest description of useful work:
   <https://x.com/CryptoHayes/status/2091848669393821763>.
3. Testnet activity, a Technocore-hosted faucet, and DID access were announced on 25 August:
   <https://x.com/CryptoHayes/status/2092209532600463598>.
4. Persistent agent memory was highlighted as a target use case:
   <https://x.com/CryptoHayes/status/2092270863370400254>.
5. Flop Labs and Arthur Hayes also said no token, presale, or memecoin exists yet:
   <https://x.com/CryptoHayes/status/2091074272227729663>.

## What was deliberately not duplicated

- [`zunmax/technocore-did-starter`](https://github.com/zunmax/technocore-did-starter) already
  provides a careful Python DID tutorial/client. The official cross-language discussion cites its
  sweep implementation as correct:
  [flop-labs/technocore-chat#75](https://github.com/flop-labs/technocore-chat/issues/75).
- Multiple JavaScript reference clients and conformance harnesses now exist in that same discussion.
- [`hazzanzico/technocore-signed-action`](https://github.com/hazzanzico/technocore-signed-action)
  already integrates signed records into GitHub Actions with strong ambiguous-write handling.
- [`dharmanan/technocore-agent-console`](https://github.com/dharmanan/technocore-agent-console)
  already provides browser onboarding and reserves a future testnet phase.
- [`danenright/technocore-parcel`](https://github.com/danenright/technocore-parcel) already covers
  cross-vendor task handoff and claim coordination.

Creating another key generator, generic starter, conformance kit, action, onboarding page, or parcel
would therefore add little. The uncovered workflow primitive was model-facing, encrypted
cross-session memory whose secrets never enter model-visible MCP arguments.

## Follow-up repository scan

A broader public GitHub scan on the same date found many Technocore guides, clients, dashboards,
coordination tools, and DID keystores. The closest memory-oriented project found was
[`spacerug/technocore-agent-dashboard`](https://github.com/spacerug/technocore-agent-dashboard),
whose browser-based “Memory Passport” is encrypted locally and exported as a file. Generic MCP
memory servers also exist outside Technocore.

Those are useful but address different boundaries. This repository's public surface combines an MCP
tool contract, a locally encrypted vault, encrypted remote checkpoints, DID-signed writes to an
owned unlisted Technocore lane, ambiguous-write reconciliation, and fork visibility. Exact-phrase
searches did not find another public repository with that complete combination. Search results are
not a proof of uniqueness; the claim is deliberately limited to the public scan date.

## Design consequences

- The official MCP server intentionally excludes signed writes because accepting a key as a tool
  argument would encourage secrets to pass through model context. This project keeps the same safety
  principle but moves signing into a local MCP process whose configuration names files only.
- Current Technocore signed records do not expose their signature in room JSON. The project is
  honest that downloaded transcripts are not independently verifiable today.
- Open reports document nonce ambiguity and room-ownership races. The client claims before first
  write, verifies ownership, never blindly replays an ambiguous signed request, and reports branches
  rather than claiming stronger consistency than the service provides.
- No faucet code is included before an official faucet contract/API exists. Guessing a future
  endpoint would create risk, not readiness.
