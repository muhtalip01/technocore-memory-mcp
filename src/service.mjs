import { CHECKPOINT_PREFIX, decodeCheckpoint, encodeCheckpoint } from './checkpoint.mjs';

function recordSequence(record) {
  const value = Number(record?.seq);
  return Number.isSafeInteger(value) && value >= 0 ? value : -1;
}

export class MemoryService {
  constructor({ vault, client }) {
    this.vault = vault;
    this.client = client;
  }

  async provision() {
    const result = await this.client.provisionOwnedRoom(this.vault);
    return {
      did: this.vault.did,
      provisioned: true,
      already_provisioned: result.alreadyProvisioned,
      reconciled: result.reconciled,
    };
  }

  async status() {
    const owner = await this.client.readOwner(this.vault.room);
    if (owner !== this.vault.did) {
      return {
        did: this.vault.did,
        provisioned: false,
        owner_conflict: owner !== null,
      };
    }
    const scan = await this.scan();
    return {
      did: this.vault.did,
      provisioned: true,
      checkpoint_count: scan.checkpoints.length,
      unreadable_checkpoint_count: scan.unreadable,
      branch_heads: scan.heads.length,
      latest_sequence: scan.latest?.seq ?? null,
    };
  }

  async scan() {
    const view = await this.client.readRoom(this.vault.room, { limit: 200 });
    const checkpoints = [];
    let unreadable = 0;
    const ids = new Set();
    for (const record of view.messages) {
      if (record?.from !== this.vault.did || typeof record?.text !== 'string') continue;
      if (!record.text.startsWith(CHECKPOINT_PREFIX)) continue;
      try {
        const checkpoint = decodeCheckpoint({
          memoryKey: this.vault.memoryKey,
          room: this.vault.room,
          text: record.text,
        });
        if (ids.has(checkpoint.id)) {
          unreadable += 1;
          continue;
        }
        ids.add(checkpoint.id);
        checkpoints.push({
          ...checkpoint,
          seq: recordSequence(record),
          nonce: String(record.nonce ?? ''),
        });
      } catch {
        unreadable += 1;
      }
    }
    checkpoints.sort((a, b) => a.seq - b.seq);
    const referenced = new Set(checkpoints.map((item) => item.previous).filter(Boolean));
    const heads = checkpoints.filter((item) => !referenced.has(item.id));
    heads.sort((a, b) => b.seq - a.seq);
    return {
      checkpoints,
      heads,
      latest: heads[0] ?? null,
      unreadable,
      first_seq: view.first_seq ?? null,
      last_seq: view.last_seq ?? null,
    };
  }

  async requireProvisioned() {
    const owner = await this.client.readOwner(this.vault.room);
    if (owner === null) {
      throw new Error('memory room is not provisioned; run `technocore-memory provision` first');
    }
    if (owner !== this.vault.did) {
      throw new Error('memory room is owned by a different DID; refuse to write');
    }
  }

  async save(state, { label = '' } = {}) {
    await this.requireProvisioned();
    const scan = await this.scan();
    const encoded = encodeCheckpoint({
      memoryKey: this.vault.memoryKey,
      room: this.vault.room,
      state,
      label,
      previous: scan.latest?.id ?? null,
    });
    const receipt = await this.client.postSignedRoom({
      seed: this.vault.seed,
      room: this.vault.room,
      text: encoded.text,
    });
    return {
      did: this.vault.did,
      checkpoint_id: encoded.id,
      previous_checkpoint_id: encoded.previous,
      sequence: recordSequence(receipt.record),
      nonce: receipt.nonce,
      plaintext_bytes: encoded.bytes,
      reconciled: receipt.reconciled,
      fork_was_present: scan.heads.length > 1,
    };
  }

  async loadLatest() {
    await this.requireProvisioned();
    const scan = await this.scan();
    if (!scan.latest) {
      return {
        found: false,
        did: this.vault.did,
        unreadable_checkpoint_count: scan.unreadable,
      };
    }
    return {
      found: true,
      did: this.vault.did,
      checkpoint_id: scan.latest.id,
      previous_checkpoint_id: scan.latest.previous,
      sequence: scan.latest.seq,
      saved_at: scan.latest.saved_at,
      label: scan.latest.label,
      state: scan.latest.state,
      branch_heads: scan.heads.map((item) => ({
        checkpoint_id: item.id,
        sequence: item.seq,
      })),
      unreadable_checkpoint_count: scan.unreadable,
    };
  }

  async history(limit = 20) {
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
      throw new Error('history limit must be an integer from 1 to 100');
    }
    await this.requireProvisioned();
    const scan = await this.scan();
    return {
      did: this.vault.did,
      checkpoints: scan.checkpoints
        .slice()
        .sort((a, b) => b.seq - a.seq)
        .slice(0, limit)
        .map((item) => ({
          checkpoint_id: item.id,
          previous_checkpoint_id: item.previous,
          sequence: item.seq,
          saved_at: item.saved_at,
          label: item.label,
        })),
      branch_heads: scan.heads.length,
      unreadable_checkpoint_count: scan.unreadable,
    };
  }
}
