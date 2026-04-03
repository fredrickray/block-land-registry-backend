import mongoose from "mongoose";

export type TransferRequestStatus = "pending" | "approved" | "rejected";

export interface PropertyRecord {
  propertyId: string;
  location: string;
  ownerName: string;
  ownerContact: string;
  registeredAt: number;
  hash: string;
}

export interface Transaction {
  id: string;
  blockIndex: number;
  type: "REGISTER" | "TRANSFER";
  propertyId: string;
  from: string;
  to: string;
  timestamp: number;
  hash: string;
  previousHash: string;
  signature: string;
  signerPublicKey: string;
}

export interface Block {
  index: number;
  timestamp: number;
  transactions: Transaction[];
  previousHash: string;
  hash: string;
  nonce: number;
}

export interface TransferRequest {
  id: string;
  propertyId: string;
  buyerName: string;
  buyerContact: string;
  status: TransferRequestStatus;
  requestedAt: number;
  resolvedAt?: number;
}

export interface BlockchainState {
  properties: Record<string, PropertyRecord>;
  transactions: Transaction[];
  blocks: Block[];
  blockIndex: number;
  transferRequests: TransferRequest[];
}

export interface ChainMeta {
  _id: string;
  nextBlockIndex: number;
}

type BlockchainStateDoc = BlockchainState & { _id: string };

const TransactionSchema = new mongoose.Schema<Transaction>(
  {
    id: { type: String, required: true, index: true },
    blockIndex: { type: Number, required: true },
    type: { type: String, required: true, enum: ["REGISTER", "TRANSFER"] },
    propertyId: { type: String, required: true, index: true },
    from: { type: String, required: true },
    to: { type: String, required: true },
    timestamp: { type: Number, required: true },
    hash: { type: String, required: true },
    previousHash: { type: String, required: true },
    signature: { type: String, required: true },
    signerPublicKey: { type: String, required: true },
  },
  { _id: false, timestamps: true },
);

const BlockSchema = new mongoose.Schema<Block>(
  {
    index: { type: Number, required: true, index: true },
    timestamp: { type: Number, required: true },
    transactions: { type: [TransactionSchema], default: [] },
    previousHash: { type: String, required: true },
    hash: { type: String, required: true },
    nonce: { type: Number, required: true },
  },
  { _id: false, timestamps: true },
);

const TransferRequestSchema = new mongoose.Schema<TransferRequest>(
  {
    id: { type: String, required: true, index: true },
    propertyId: { type: String, required: true, index: true },
    buyerName: { type: String, required: true },
    buyerContact: { type: String, required: true },
    status: { type: String, required: true, enum: ["pending", "approved", "rejected"], index: true },
    requestedAt: { type: Number, required: true },
    resolvedAt: { type: Number, required: false },
  },
  { _id: false, timestamps: true },
);

const PropertySchema = new mongoose.Schema<PropertyRecord>(
  {
    propertyId: { type: String, required: true, unique: true, index: true },
    location: { type: String, required: true },
    ownerName: { type: String, required: true, index: true },
    ownerContact: { type: String, required: true },
    registeredAt: { type: Number, required: true },
    hash: { type: String, required: true },
  },
  { timestamps: true, versionKey: false },
);

const TransactionDocSchema = new mongoose.Schema<Transaction>(
  {
    id: { type: String, required: true, unique: true, index: true },
    blockIndex: { type: Number, required: true, index: true },
    type: { type: String, required: true, enum: ["REGISTER", "TRANSFER"] },
    propertyId: { type: String, required: true, index: true },
    from: { type: String, required: true },
    to: { type: String, required: true },
    timestamp: { type: Number, required: true },
    hash: { type: String, required: true },
    previousHash: { type: String, required: true },
    signature: { type: String, required: true },
    signerPublicKey: { type: String, required: true },
  },
  { timestamps: true, versionKey: false },
);

const BlockDocSchema = new mongoose.Schema<Block>(
  {
    index: { type: Number, required: true, unique: true, index: true },
    timestamp: { type: Number, required: true },
    transactions: { type: [TransactionSchema], default: [] },
    previousHash: { type: String, required: true },
    hash: { type: String, required: true },
    nonce: { type: Number, required: true },
  },
  { timestamps: true, versionKey: false },
);

const TransferRequestDocSchema = new mongoose.Schema<TransferRequest>(
  {
    id: { type: String, required: true, unique: true, index: true },
    propertyId: { type: String, required: true, index: true },
    buyerName: { type: String, required: true },
    buyerContact: { type: String, required: true },
    status: { type: String, required: true, enum: ["pending", "approved", "rejected"], index: true },
    requestedAt: { type: Number, required: true },
    resolvedAt: { type: Number, required: false },
  },
  { timestamps: true, versionKey: false },
);

const ChainMetaSchema = new mongoose.Schema<ChainMeta>(
  {
    _id: { type: String, required: true },
    nextBlockIndex: { type: Number, required: true },
  },
  { timestamps: true, versionKey: false },
);

const BlockchainStateSchema = new mongoose.Schema<BlockchainStateDoc>(
  {
    _id: { type: String, required: true },
    properties: { type: Object, default: {} },
    transactions: { type: [TransactionSchema], default: [] },
    blocks: { type: [BlockSchema], default: [] },
    blockIndex: { type: Number, required: true },
    transferRequests: { type: [TransferRequestSchema], default: [] },
  },
  { versionKey: false, timestamps: true },
);

export const BlockchainStateModel = mongoose.model<BlockchainStateDoc>(
  "BlockchainState",
  BlockchainStateSchema,
);

export const PropertyModel = mongoose.model<PropertyRecord>("Property", PropertySchema);
export const TransactionModel = mongoose.model<Transaction>("Transaction", TransactionDocSchema);
export const BlockModel = mongoose.model<Block>("Block", BlockDocSchema);
export const TransferRequestModel = mongoose.model<TransferRequest>(
  "TransferRequest",
  TransferRequestDocSchema,
);
export const ChainMetaModel = mongoose.model<ChainMeta>("ChainMeta", ChainMetaSchema);

