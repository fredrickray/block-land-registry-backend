import crypto from "crypto";
import { merkleRootFromBlockHashes } from "../blockchain/merkle";
import { BlockModel } from "../models/BlockchainState";
import type { Block } from "../models/BlockchainState";
import { LedgerAnchorModel, type LedgerAnchor } from "../models/LedgerAnchor";
import { env } from "../env";

async function submitEthereumAnchor(merkleRootHex: string): Promise<{ txHash: string; chainId: number } | null> {
  if (!env.ETHEREUM_RPC_URL || !env.ANCHOR_PRIVATE_KEY) return null;

  const { JsonRpcProvider, Wallet } = await import("ethers");
  const provider = new JsonRpcProvider(env.ETHEREUM_RPC_URL);
  const wallet = new Wallet(env.ANCHOR_PRIVATE_KEY, provider);
  const root = merkleRootHex.replace(/^0x/i, "");
  if (root.length !== 64) throw new Error("Merkle root must be 32-byte hex");
  const data = `0x${root}` as `0x${string}`;
  const tx = await wallet.sendTransaction({
    to: wallet.address,
    value: 0n,
    data,
  });
  const receipt = await tx.wait();
  if (!receipt) throw new Error("Anchor transaction not mined");
  const net = await provider.getNetwork();
  return { txHash: receipt.hash, chainId: Number(net.chainId) };
}

/**
 * Anchor all blocks with index > lastAnchoredToIndex (exclusive) up to current chain tip.
 * Off-chain anchor is always written to Mongo. Ethereum anchor is optional (env).
 */
export async function anchorPendingBlocks(): Promise<{
  success: boolean;
  message: string;
  anchor?: Omit<LedgerAnchor, "_id">;
}> {
  const latest = await LedgerAnchorModel.findOne().sort({ toBlockIndex: -1 }).lean().exec();
  const afterIndex = latest?.toBlockIndex ?? -1;

  const blocks = await BlockModel.find({ index: { $gt: afterIndex } })
    .sort({ index: 1 })
    .lean<Block[]>()
    .exec();

  if (blocks.length === 0) {
    return { success: false, message: "No new blocks to anchor since the last anchor." };
  }

  const blockHashes = blocks.map((b) => b.hash);
  const merkleRoot = merkleRootFromBlockHashes(blockHashes);
  const fromBlockIndex = blocks[0].index;
  const toBlockIndex = blocks[blocks.length - 1].index;
  const anchorId = `ANC-${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;
  const anchoredAt = Date.now();

  let target: LedgerAnchor["target"] = "off_chain";
  let chainTxHash: string | undefined;
  let chainId: number | undefined;

  const onChain = await submitEthereumAnchor(merkleRoot);
  if (onChain) {
    target = "ethereum";
    chainTxHash = onChain.txHash;
    chainId = onChain.chainId;
  }

  await LedgerAnchorModel.create({
    anchorId,
    fromBlockIndex,
    toBlockIndex,
    blockCount: blocks.length,
    blockHashes,
    merkleRoot,
    target,
    chainTxHash,
    chainId,
    anchoredAt,
  });

  const anchor = await LedgerAnchorModel.findOne({ anchorId }).lean().exec();

  return {
    success: true,
    message:
      target === "ethereum"
        ? `Anchored blocks ${fromBlockIndex}–${toBlockIndex} to MongoDB and Ethereum.`
        : `Anchored blocks ${fromBlockIndex}–${toBlockIndex} to MongoDB (set ETHEREUM_RPC_URL + ANCHOR_PRIVATE_KEY for on-chain anchoring).`,
    anchor: anchor ?? undefined,
  };
}

export async function getLatestAnchor(): Promise<LedgerAnchor | null> {
  const doc = await LedgerAnchorModel.findOne().sort({ anchoredAt: -1 }).lean().exec();
  return doc;
}

export async function listAnchors(limit = 20): Promise<LedgerAnchor[]> {
  return LedgerAnchorModel.find().sort({ anchoredAt: -1 }).limit(limit).lean().exec();
}

/**
 * Recompute Merkle root from stored block hashes and compare (integrity of anchor record).
 */
export function verifyAnchorMerkle(anchor: Pick<LedgerAnchor, "blockHashes" | "merkleRoot">): boolean {
  const computed = merkleRootFromBlockHashes(anchor.blockHashes);
  return computed.toLowerCase() === anchor.merkleRoot.toLowerCase();
}
