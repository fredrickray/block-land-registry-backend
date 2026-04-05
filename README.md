# Block Land Registry Backend

Express + MongoDB REST API for the land registry ledger, with a **middle-path** design: authoritative state in MongoDB, Merkle batch **anchors** (off-chain records, optional on-chain commit).

## Setup

1. Start MongoDB (local example):
   - `mongodb://127.0.0.1:27017/block-land-registry`
2. Configure environment:
   - Copy `.env.example` to `.env` (or set `MONGODB_URI`, `PORT`, `CORS_ORIGIN`)
3. Run:
   - `npm run dev`

The API is served under:
- `http://localhost:4000/api`

## Key Endpoints

- `POST /api/ledger/seed` seed demo data (idempotent)
- `POST /api/ledger/reset` reset the ledger
- `POST /api/properties/register` register a new property
- `GET /api/properties/search?query=` search properties
- `GET /api/properties/:propertyId/verify` verify property & return tx trail
- `POST /api/transfers/request` submit a transfer request
- `GET /api/transfers/requests/seller/:sellerName` list seller-side requests
- `POST /api/transfers/requests/:requestId/approve` approve request (executes transfer)
- `POST /api/transfers/requests/:requestId/reject` reject request
- `GET /api/transactions/purchase-history?buyerName=` buyer purchase history
- `GET /api/transactions` all transactions
- `GET /api/blocks` all blocks
- `GET /api/chain/head` latest block hash
- `GET /api/chain/validate` validate internal chain links + tx signatures

### Middle-path anchoring

- `POST /api/anchor` — batch all blocks **since the last anchor**, compute a **Merkle root** over their hashes, store an anchor document in MongoDB.
- `GET /api/anchor/latest` — latest anchor metadata + Merkle root.
- `GET /api/anchor/history?limit=` — recent anchors.
- `GET /api/anchor/:anchorId/verify` — recompute Merkle root from stored `blockHashes` and compare.

Optional **Ethereum** anchoring: set in `.env`:

- `ETHEREUM_RPC_URL` — JSON-RPC URL (e.g. Sepolia)
- `ANCHOR_PRIVATE_KEY` — funded wallet `0x…` (pays gas)

The server sends a transaction to itself with `data` = the 32-byte Merkle root (cheap proof-of-existence on-chain). If these are unset, anchors remain **MongoDB-only** (still useful for audit batches).

