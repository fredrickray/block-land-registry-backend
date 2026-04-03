import crypto from "crypto";
import type {
  BlockchainState,
  PropertyRecord,
  Transaction,
  Block,
  TransferRequest,
} from "../models/BlockchainState";
import {
  BlockModel,
  BlockchainStateModel,
  ChainMetaModel,
  PropertyModel,
  TransactionModel,
  TransferRequestModel,
} from "../models/BlockchainState";

const SINGLETON_ID = "singleton"; // legacy migration source
const CHAIN_META_ID = "main-chain";
const ZERO_PREVIOUS_HASH =
  "0x0000000000000000000000000000000000000000000000000000000000000000";
const signer = crypto.generateKeyPairSync("ec", { namedCurve: "secp256k1" });
const signerPrivateKeyPem = signer.privateKey.export({ type: "sec1", format: "pem" }).toString();
const signerPublicKeyPem = signer.publicKey.export({ type: "spki", format: "pem" }).toString();

export function generateHash(data: string): string {
  return `0x${crypto.createHash("sha256").update(data).digest("hex")}`;
}

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) =>
    a.localeCompare(b),
  );
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`).join(",")}}`;
}

function signPayload(payload: Record<string, unknown>): string {
  const sign = crypto.createSign("SHA256");
  sign.update(stableStringify(payload));
  sign.end();
  return sign.sign(signerPrivateKeyPem, "base64");
}

function verifySignature(payload: Record<string, unknown>, signature: string, publicKey: string): boolean {
  const verify = crypto.createVerify("SHA256");
  verify.update(stableStringify(payload));
  verify.end();
  return verify.verify(publicKey, signature, "base64");
}

function getDefaultState(): BlockchainState {
  return {
    properties: {},
    transactions: [],
    blocks: [
      {
        index: 0,
        timestamp: Date.now(),
        transactions: [],
        previousHash: ZERO_PREVIOUS_HASH,
        hash: generateHash("genesis-block"),
        nonce: 0,
      },
    ],
    blockIndex: 1,
    transferRequests: [],
  };
}

async function ensureGenesisBlock() {
  const hasBlock = await BlockModel.exists({ index: 0 });
  if (hasBlock) return;
  const genesisBlock: Block = {
    index: 0,
    timestamp: Date.now(),
    transactions: [],
    previousHash: ZERO_PREVIOUS_HASH,
    hash: generateHash("genesis-block"),
    nonce: 0,
  };
  await BlockModel.create(genesisBlock);
  await ChainMetaModel.findByIdAndUpdate(
    CHAIN_META_ID,
    { $setOnInsert: { nextBlockIndex: 1 } },
    { upsert: true, new: true },
  );
}

async function migrateLegacyStateIfPresent() {
  const existing = await PropertyModel.exists({});
  if (existing) return;
  const legacy = await BlockchainStateModel.findById(SINGLETON_ID).lean<BlockchainState>().exec();
  if (!legacy) return;

  const properties = Object.values(legacy.properties);
  if (properties.length) await PropertyModel.insertMany(properties);
  if (legacy.transactions.length) await TransactionModel.insertMany(legacy.transactions);
  if (legacy.blocks.length) await BlockModel.insertMany(legacy.blocks);
  if (legacy.transferRequests.length) await TransferRequestModel.insertMany(legacy.transferRequests);
  await ChainMetaModel.findByIdAndUpdate(
    CHAIN_META_ID,
    { $set: { nextBlockIndex: legacy.blockIndex } },
    { upsert: true, new: true },
  );
}

async function ensureChainReady() {
  await ensureGenesisBlock();
  await migrateLegacyStateIfPresent();
  const meta = await ChainMetaModel.findById(CHAIN_META_ID).lean().exec();
  if (!meta) {
    const lastBlock = await BlockModel.findOne().sort({ index: -1 }).lean().exec();
    const next = (lastBlock?.index ?? 0) + 1;
    await ChainMetaModel.create({ _id: CHAIN_META_ID, nextBlockIndex: next });
  }
}

async function loadStateFromDB(): Promise<BlockchainState> {
  await ensureChainReady();
  const [propertiesArr, transactions, blocks, transferRequests, meta] = await Promise.all([
    PropertyModel.find().lean<PropertyRecord[]>().exec(),
    TransactionModel.find().sort({ timestamp: 1 }).lean<Transaction[]>().exec(),
    BlockModel.find().sort({ index: 1 }).lean<Block[]>().exec(),
    TransferRequestModel.find().sort({ requestedAt: 1 }).lean<TransferRequest[]>().exec(),
    ChainMetaModel.findById(CHAIN_META_ID).lean().exec(),
  ]);
  const properties = propertiesArr.reduce<Record<string, PropertyRecord>>((acc, p) => {
    acc[p.propertyId] = p;
    return acc;
  }, {});
  return {
    properties,
    transactions,
    blocks,
    blockIndex: meta?.nextBlockIndex ?? blocks.length,
    transferRequests,
  };
}

async function appendTransactionAsBlock(
  txInput: Omit<Transaction, "signature" | "signerPublicKey" | "hash" | "id" | "blockIndex" | "previousHash">,
) {
  await ensureChainReady();
  const [head, meta] = await Promise.all([
    BlockModel.findOne().sort({ index: -1 }).lean<Block>().exec(),
    ChainMetaModel.findById(CHAIN_META_ID).lean().exec(),
  ]);
  const nextBlockIndex = meta?.nextBlockIndex ?? (head?.index ?? 0) + 1;
  const previousHash = head?.hash ?? ZERO_PREVIOUS_HASH;
  const timestamp = txInput.timestamp ?? Date.now();
  const txPayload = {
    type: txInput.type,
    propertyId: txInput.propertyId,
    from: txInput.from,
    to: txInput.to,
    timestamp,
    blockIndex: nextBlockIndex,
    previousHash,
  };
  const signature = signPayload(txPayload);
  const txHash = generateHash(stableStringify({ ...txPayload, signature }));
  const tx: Transaction = {
    id: `TX-${Date.now()}-${crypto.randomBytes(4).toString("hex")}`,
    blockIndex: nextBlockIndex,
    type: txInput.type,
    propertyId: txInput.propertyId,
    from: txInput.from,
    to: txInput.to,
    timestamp,
    hash: txHash,
    previousHash,
    signature,
    signerPublicKey: signerPublicKeyPem,
  };
  const nonce = crypto.randomInt(10000, 99999);
  const block: Block = {
    index: nextBlockIndex,
    timestamp,
    transactions: [tx],
    previousHash,
    hash: generateHash(stableStringify({ index: nextBlockIndex, timestamp, previousHash, nonce, txHash })),
    nonce,
  };
  await Promise.all([
    TransactionModel.create(tx),
    BlockModel.create(block),
    ChainMetaModel.findByIdAndUpdate(CHAIN_META_ID, { $set: { nextBlockIndex: nextBlockIndex + 1 } }).exec(),
  ]);
  return { tx, block };
}

export async function getState(): Promise<BlockchainState> {
  return loadStateFromDB();
}

export async function seedDemoData() {
  const state = await loadStateFromDB();
  if (Object.keys(state.properties).length > 0) return state;

  const demoProperties = [
    {
      propertyId: "PROP-001",
      location: "Plot 15, Block A, Victoria Island, Lagos",
      ownerName: "Adebayo Ogunlesi",
      ownerContact: "adebayo@email.com",
    },
    {
      propertyId: "PROP-002",
      location: "No. 42 Crescent Road, Wuse II, Abuja",
      ownerName: "Chioma Nwosu",
      ownerContact: "chioma@email.com",
    },
    {
      propertyId: "PROP-003",
      location: "Lot 7, GRA Phase 2, Port Harcourt",
      ownerName: "Ibrahim Musa",
      ownerContact: "ibrahim@email.com",
    },
  ];

  for (let i = 0; i < demoProperties.length; i++) {
    const p = demoProperties[i];
    const registeredAt = Date.now() - (3 - i) * 86400000;
    const hash = generateHash(stableStringify({ ...p, registeredAt }));
    await PropertyModel.create({ ...p, registeredAt, hash });
    await appendTransactionAsBlock({
      type: "REGISTER",
      propertyId: p.propertyId,
      from: "SYSTEM",
      to: p.ownerName,
      timestamp: registeredAt,
    });
  }

  const property = await PropertyModel.findOne({ propertyId: "PROP-001" }).exec();
  if (property) {
    property.ownerName = "Fatima Bello";
    property.ownerContact = "fatima@email.com";
    property.hash = generateHash(
      stableStringify({
        propertyId: property.propertyId,
        location: property.location,
        ownerName: property.ownerName,
        ownerContact: property.ownerContact,
        timestamp: Date.now(),
      }),
    );
    await property.save();
    await appendTransactionAsBlock({
      type: "TRANSFER",
      propertyId: "PROP-001",
      from: "Adebayo Ogunlesi",
      to: "Fatima Bello",
      timestamp: Date.now() - 43200000,
    });
  }

  return loadStateFromDB();
}

export async function registerProperty(
  propertyId: string,
  location: string,
  ownerName: string,
  ownerContact: string,
): Promise<{ success: boolean; message: string; hash?: string }> {
  const state = await loadStateFromDB();
  if (state.properties[propertyId]) {
    return { success: false, message: "Property ID already exists on the blockchain." };
  }

  const hash = generateHash(
    JSON.stringify({
      propertyId,
      location,
      ownerName,
      ownerContact,
      timestamp: Date.now(),
    }),
  );

  await PropertyModel.create({
    propertyId,
    location,
    ownerName,
    ownerContact,
    registeredAt: Date.now(),
    hash,
  });
  await appendTransactionAsBlock({
    type: "REGISTER",
    propertyId,
    from: "SYSTEM",
    to: ownerName,
    timestamp: Date.now(),
  });
  return { success: true, message: "Property registered on blockchain.", hash };
}

export async function transferOwnership(
  propertyId: string,
  newOwnerName: string,
  newOwnerContact: string,
): Promise<{ success: boolean; message: string }> {
  const property = await PropertyModel.findOne({ propertyId }).exec();

  if (!property) {
    return { success: false, message: "Property not found on blockchain." };
  }

  const previousOwner = property.ownerName;
  property.ownerName = newOwnerName;
  property.ownerContact = newOwnerContact;
  property.hash = generateHash(stableStringify({ ...property.toObject(), timestamp: Date.now() }));
  await property.save();
  await appendTransactionAsBlock({
    type: "TRANSFER",
    propertyId,
    from: previousOwner,
    to: newOwnerName,
    timestamp: Date.now(),
  });
  return { success: true, message: `Ownership transferred from ${previousOwner} to ${newOwnerName}.` };
}

export async function verifyProperty(
  propertyId: string,
): Promise<{ found: boolean; property?: PropertyRecord; verified: boolean; transactions: Transaction[] }> {
  const state = await loadStateFromDB();
  const property = state.properties[propertyId];

  if (!property) {
    return { found: false, verified: false, transactions: [] };
  }

  const txs = state.transactions.filter((t) => t.propertyId === propertyId);
  return { found: true, property, verified: true, transactions: txs };
}

export async function getAllTransactions(): Promise<Transaction[]> {
  return TransactionModel.find().sort({ timestamp: 1 }).lean<Transaction[]>().exec();
}

export async function getAllProperties(): Promise<PropertyRecord[]> {
  return PropertyModel.find().lean<PropertyRecord[]>().exec();
}

export async function getBlocks(): Promise<Block[]> {
  return BlockModel.find().sort({ index: 1 }).lean<Block[]>().exec();
}

export async function resetBlockchain() {
  await Promise.all([
    PropertyModel.deleteMany({}).exec(),
    TransactionModel.deleteMany({}).exec(),
    BlockModel.deleteMany({}).exec(),
    TransferRequestModel.deleteMany({}).exec(),
    ChainMetaModel.deleteMany({}).exec(),
    BlockchainStateModel.deleteOne({ _id: SINGLETON_ID }).exec(),
  ]);
  await ensureGenesisBlock();
}

// Buyer functions
export async function requestTransfer(
  propertyId: string,
  buyerName: string,
  buyerContact: string,
): Promise<{ success: boolean; message: string }> {
  const property = await PropertyModel.findOne({ propertyId }).lean<PropertyRecord>().exec();
  if (!property) return { success: false, message: "Property not found on blockchain." };

  const existing = await TransferRequestModel.findOne({ propertyId, status: "pending" }).lean().exec();
  if (existing) return { success: false, message: "A pending transfer request already exists for this property." };

  if (property.ownerName === buyerName) return { success: false, message: "You already own this property." };

  await TransferRequestModel.create({
    id: `REQ-${Date.now()}`,
    propertyId,
    buyerName,
    buyerContact,
    status: "pending",
    requestedAt: Date.now(),
  });
  return { success: true, message: "Transfer request submitted successfully." };
}

export async function getTransferRequests(): Promise<TransferRequest[]> {
  return TransferRequestModel.find().sort({ requestedAt: 1 }).lean<TransferRequest[]>().exec();
}

export async function getTransferRequestsForSeller(sellerName: string): Promise<TransferRequest[]> {
  const state = await loadStateFromDB();
  return state.transferRequests.filter((r) => {
    const property = state.properties[r.propertyId];
    return property && property.ownerName.toLowerCase() === sellerName.toLowerCase();
  });
}

export async function approveTransferRequest(requestId: string): Promise<{ success: boolean; message: string }> {
  const request = await TransferRequestModel.findOne({ id: requestId }).exec();
  if (!request) return { success: false, message: "Request not found." };
  if (request.status !== "pending") return { success: false, message: "Request already resolved." };

  request.status = "approved";
  request.resolvedAt = Date.now();

  // Execute the transfer
  const property = await PropertyModel.findOne({ propertyId: request.propertyId }).exec();
  if (!property) return { success: false, message: "Property not found." };

  const previousOwner = property.ownerName;
  property.ownerName = request.buyerName;
  property.ownerContact = request.buyerContact;
  property.hash = generateHash(stableStringify({ ...property.toObject(), timestamp: Date.now() }));
  await Promise.all([
    property.save(),
    request.save(),
    appendTransactionAsBlock({
      type: "TRANSFER",
      propertyId: request.propertyId,
      from: previousOwner,
      to: request.buyerName,
      timestamp: Date.now(),
    }),
  ]);
  return { success: true, message: `Transfer approved. Ownership transferred to ${request.buyerName}.` };
}

export async function rejectTransferRequest(requestId: string): Promise<{ success: boolean; message: string }> {
  const request = await TransferRequestModel.findOne({ id: requestId }).exec();
  if (!request) return { success: false, message: "Request not found." };
  if (request.status !== "pending") return { success: false, message: "Request already resolved." };

  request.status = "rejected";
  request.resolvedAt = Date.now();

  await request.save();
  return { success: true, message: "Transfer request rejected." };
}

export async function getPropertiesByOwner(ownerName: string): Promise<PropertyRecord[]> {
  return PropertyModel.find({
    ownerName: { $regex: `^${ownerName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, $options: "i" },
  })
    .lean<PropertyRecord[]>()
    .exec();
}

export async function getPurchaseHistory(buyerName: string): Promise<Transaction[]> {
  return TransactionModel.find({
    to: { $regex: `^${buyerName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, $options: "i" },
  })
    .sort({ timestamp: 1 })
    .lean<Transaction[]>()
    .exec();
}

export async function searchProperties(query: string): Promise<PropertyRecord[]> {
  const q = query.trim();
  if (!q) return PropertyModel.find().lean<PropertyRecord[]>().exec();
  const rx = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
  return PropertyModel.find({
    $or: [{ propertyId: rx }, { location: rx }, { ownerName: rx }],
  })
    .lean<PropertyRecord[]>()
    .exec();
}

export async function getChainHead(): Promise<{ hash: string; index: number }> {
  const head = await BlockModel.findOne().sort({ index: -1 }).lean<Block>().exec();
  return { hash: head?.hash ?? "", index: head?.index ?? 0 };
}

export async function validateChain(): Promise<{
  valid: boolean;
  issues: string[];
  stats: { blocks: number; transactions: number };
}> {
  const [blocks, transactions] = await Promise.all([
    BlockModel.find().sort({ index: 1 }).lean<Block[]>().exec(),
    TransactionModel.find().sort({ timestamp: 1 }).lean<Transaction[]>().exec(),
  ]);
  const issues: string[] = [];

  for (let i = 1; i < blocks.length; i++) {
    if (blocks[i].previousHash !== blocks[i - 1].hash) {
      issues.push(`Broken block link at index ${blocks[i].index}`);
    }
  }

  for (const tx of transactions) {
    const payload = {
      type: tx.type,
      propertyId: tx.propertyId,
      from: tx.from,
      to: tx.to,
      timestamp: tx.timestamp,
      blockIndex: tx.blockIndex,
      previousHash: tx.previousHash,
    };
    if (!verifySignature(payload, tx.signature, tx.signerPublicKey)) {
      issues.push(`Invalid tx signature for ${tx.id}`);
    }
  }

  return {
    valid: issues.length === 0,
    issues,
    stats: { blocks: blocks.length, transactions: transactions.length },
  };
}

