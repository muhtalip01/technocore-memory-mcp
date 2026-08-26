# Project site

This directory contains the public explanation and evidence surface for Technocore Memory MCP. It
is intentionally static: it does not accept vaults, passphrases, wallet material, room capabilities,
or checkpoint bodies.

Production URL: <https://technocore-memory-mcp.mkuru0.chatgpt.site>

## Local development

Requires Node.js 22.13 or newer.

```console
npm ci
npm run lint
npm run build
npm run dev
```

The site is built with the OpenAI Sites scaffold and `vinext`. Production deployment configuration
lives in `.openai/hosting.json`; keep its opaque `project_id` unchanged.

## Content rules

- Link claims to inspectable source, CI, or Technocore receipts.
- Describe Technocore as an ephemeral service, not a blockchain or backup.
- Never add a form that requests a seed, passphrase, vault, wallet, or private room URL.
- Keep the independent-community-project and no-airdrop-guarantee notices visible.
