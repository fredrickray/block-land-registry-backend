# Block Land Registry Backend

Express + MongoDB REST API that mirrors the simulated ledger in `src/lib/blockchain.ts`.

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

