import crypto from "crypto";

/** Normalize a 0x-prefixed hex block hash to a 32-byte leaf digest (SHA-256). */
function leafDigest(blockHashHex: string): Buffer {
  const hex = blockHashHex.replace(/^0x/i, "");
  const buf = Buffer.from(hex, "hex");
  return crypto.createHash("sha256").update(buf).digest();
}

function pairHash(left: Buffer, right: Buffer): Buffer {
  return crypto.createHash("sha256").update(Buffer.concat([left, right])).digest();
}

/**
 * Binary Merkle root over block hashes. Odd levels duplicate the last node.
 * Returns 0x + 64 hex chars (32 bytes).
 */
export function merkleRootFromBlockHashes(blockHashes: string[]): string {
  if (blockHashes.length === 0) {
    return `0x${"0".repeat(64)}`;
  }
  let level: Buffer[] = blockHashes.map(leafDigest);
  while (level.length > 1) {
    const next: Buffer[] = [];
    for (let i = 0; i < level.length; i += 2) {
      const left = level[i];
      const right = i + 1 < level.length ? level[i + 1] : level[i];
      next.push(pairHash(left, right));
    }
    level = next;
  }
  return `0x${level[0].toString("hex")}`;
}
