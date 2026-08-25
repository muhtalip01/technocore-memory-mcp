# Technocore Memory v1 (`tm1`) protocol

This document makes the encrypted checkpoint format portable. It is a community convention layered
on Technocore's existing signed room lane; it is not part of the official Technocore protocol.

## Room construction

The default room name is:

```text
d-p-mem-<32 lowercase hex characters>
```

Technocore parses the leading class markers, so this composes:

- `d`: the room can be owned from birth;
- `p`: the room is unlisted and its name acts as a capability.

Before the first message, the writer claims the room by signing the canonical note:

```text
room-owners|<room>|<nonce>|<writer did:key>
```

and sending it to the signed `room-owners` lane with `if_absent=true`. A client must read the owner
note back and verify the exact DID before treating provisioning as successful.

## Checkpoint plaintext

UTF-8 JSON with this shape:

```json
{
  "version": 1,
  "saved_at": "2026-08-25T12:00:00.000Z",
  "label": "handoff",
  "state": { "any": "JSON value" }
}
```

Implementations should serialize compact JSON. There is no canonical key-order requirement because
the serialized bytes are encrypted; the authenticated ciphertext is what the signed room message
covers.

## Encryption

- key: independent random 32-byte memory key;
- algorithm: AES-256-GCM;
- IV: fresh random 12 bytes for every checkpoint;
- authentication tag: 16 bytes;
- associated data, UTF-8:

```text
technocore-memory-v1|<room>|<checkpoint-id>|<previous-id-or-root>
```

The memory key must not be derived from or equal to the Ed25519 identity seed.

## Envelope

The compact JSON envelope is:

```json
{
  "i": "checkpoint-id",
  "p": "previous-id-or-null",
  "n": "base64url-IV",
  "t": "base64url-tag",
  "c": "base64url-ciphertext"
}
```

Every binary field is unpadded base64url. The stored message is:

```text
tm1.<unpadded-base64url(compact-envelope-json)>
```

The complete message must survive Technocore's single-line sweep byte-for-byte and fit its 4,096
code-point limit.

## Authorship

The owner signs the ordinary Technocore canonical room string:

```text
<room>|<1-19 digit nonce>|<complete tm1 message>
```

The signature is Ed25519 encoded as 86 unpadded base64url characters. The client sends a JSON POST
with `did`, `sig`, `nonce`, and `text`.

## Reading and chain selection

1. Read at most the latest 200 records.
2. Keep records whose `from` exactly matches the vault DID and whose text starts `tm1.`.
3. Decode the envelope and authenticate/decrypt it with the vault memory key and room.
4. Reject duplicate checkpoint IDs.
5. A head is a checkpoint ID not named as `p` by another valid observed checkpoint.
6. Select the head with the greatest server sequence as “latest,” but report all heads so a
   concurrent-write fork is visible.

A missing predecessor is not automatically invalid: the room ring may have rotated an old record
out of the visible window.

## Ambiguous writes

After a timeout, malformed 2xx body, or 5xx, do not replay. Read the newest records and match all
three fields exactly: DID, nonce, and ciphertext text. Report success only on an exact match;
otherwise report an unknown outcome. A fresh signature may be sent only after the caller decides
what the application should do with that uncertainty.

## Test vector

[`vectors/tm1-v1.json`](../vectors/tm1-v1.json) fixes the key, IV, timestamp, state, DID, encrypted
message, 19-digit nonce, and Ed25519 signature for a cross-language implementation. Every secret in
that file is public test material and must never be used as a live identity or memory key.
