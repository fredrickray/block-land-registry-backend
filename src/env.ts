import dotenv from "dotenv";

dotenv.config();

export const env = {
  PORT: Number(process.env.PORT ?? 4000),
  MONGODB_URI: process.env.MONGODB_URI ?? "mongodb://127.0.0.1:27017/block-land-registry",
  CORS_ORIGIN: process.env.CORS_ORIGIN ?? "*",
  SEED_DEMO: String(process.env.SEED_DEMO ?? "false").toLowerCase() === "true",
  JWT_SECRET: process.env.JWT_SECRET ?? "change-me-super-secret",
};

