import dotenv from "dotenv";

dotenv.config();

export const env = {
  PORT: Number(process.env.PORT ?? 4000),
  MONGODB_URI: process.env.MONGODB_URI ?? "mongodb://127.0.0.1:27017/block-land-registry",
  CORS_ORIGIN: process.env.CORS_ORIGIN ?? "*",
  SEED_DEMO: String(process.env.SEED_DEMO ?? "false").toLowerCase() === "true",
  JWT_SECRET: process.env.JWT_SECRET ?? "change-me-super-secret",
  /** Optional: JSON-RPC URL (e.g. Sepolia) to submit Merkle root on-chain. */
  ETHEREUM_RPC_URL: process.env.ETHEREUM_RPC_URL ?? "",
  /** Optional: hex private key (0x…) for the wallet that pays gas for anchor txs. */
  ANCHOR_PRIVATE_KEY: process.env.ANCHOR_PRIVATE_KEY ?? "",
};

