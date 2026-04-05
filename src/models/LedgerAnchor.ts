import mongoose from "mongoose";

export type AnchorTarget = "off_chain" | "ethereum";

export interface LedgerAnchor {
  anchorId: string;
  fromBlockIndex: number;
  toBlockIndex: number;
  blockCount: number;
  /** Block hashes included in this batch (for local verification / audit). */
  blockHashes: string[];
  merkleRoot: string;
  target: AnchorTarget;
  chainTxHash?: string;
  chainId?: number;
  anchoredAt: number;
}

const LedgerAnchorSchema = new mongoose.Schema<LedgerAnchor>(
  {
    anchorId: { type: String, required: true, unique: true, index: true },
    fromBlockIndex: { type: Number, required: true, index: true },
    toBlockIndex: { type: Number, required: true, index: true },
    blockCount: { type: Number, required: true },
    blockHashes: { type: [String], required: true },
    merkleRoot: { type: String, required: true, index: true },
    target: { type: String, required: true, enum: ["off_chain", "ethereum"] },
    chainTxHash: { type: String, required: false },
    chainId: { type: Number, required: false },
    anchoredAt: { type: Number, required: true },
  },
  { timestamps: true, versionKey: false },
);

export const LedgerAnchorModel = mongoose.model<LedgerAnchor>("LedgerAnchor", LedgerAnchorSchema);
