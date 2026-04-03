import { Router } from "express";
import { z } from "zod";
import {
  approveTransferRequest,
  getAllProperties,
  getAllTransactions,
  getChainHead,
  getBlocks,
  getPurchaseHistory,
  getPropertiesByOwner,
  getState,
  getTransferRequests,
  getTransferRequestsForSeller,
  registerProperty,
  rejectTransferRequest,
  requestTransfer,
  searchProperties,
  seedDemoData,
  resetBlockchain,
  transferOwnership,
  validateChain,
  verifyProperty,
} from "../blockchain/ledger";

export const apiRouter = Router();

apiRouter.get("/health", (_req, res) => res.json({ ok: true }));

apiRouter.post("/ledger/seed", async (_req, res, next) => {
  try {
    const state = await seedDemoData();
    res.json({
      success: true,
      stats: {
        properties: Object.keys(state.properties).length,
        transfers: state.transactions.filter((t) => t.type === "TRANSFER").length,
        blocks: state.blocks.length,
      },
    });
  } catch (err) {
    next(err);
  }
});

apiRouter.post("/ledger/reset", async (_req, res, next) => {
  try {
    await resetBlockchain();
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

const RegisterPropertyBody = z.object({
  propertyId: z.string().min(1),
  location: z.string().min(1),
  ownerName: z.string().min(1),
  ownerContact: z.string().min(1),
});

apiRouter.post("/properties/register", async (req, res, next) => {
  try {
    const body = RegisterPropertyBody.parse(req.body);
    const result = await registerProperty(body.propertyId, body.location, body.ownerName, body.ownerContact);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

apiRouter.get("/properties", async (_req, res, next) => {
  try {
    const properties = await getAllProperties();
    res.json(properties);
  } catch (err) {
    next(err);
  }
});

apiRouter.get("/properties/search", async (req, res, next) => {
  try {
    const query = z.string().optional().parse(req.query.query);
    const properties = await searchProperties(query ?? "");
    res.json(properties);
  } catch (err) {
    next(err);
  }
});

apiRouter.get("/properties/owner/:ownerName", async (req, res, next) => {
  try {
    const ownerName = req.params.ownerName;
    const properties = await getPropertiesByOwner(ownerName);
    res.json(properties);
  } catch (err) {
    next(err);
  }
});

apiRouter.get("/properties/:propertyId/verify", async (req, res, next) => {
  try {
    const propertyId = req.params.propertyId;
    const result = await verifyProperty(propertyId);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

const RequestTransferBody = z.object({
  propertyId: z.string().min(1),
  buyerName: z.string().min(1),
  buyerContact: z.string().min(1),
});

apiRouter.post("/transfers/request", async (req, res, next) => {
  try {
    const body = RequestTransferBody.parse(req.body);
    const result = await requestTransfer(body.propertyId, body.buyerName, body.buyerContact);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

apiRouter.get("/transfers/requests", async (_req, res, next) => {
  try {
    const requests = await getTransferRequests();
    res.json(requests);
  } catch (err) {
    next(err);
  }
});

apiRouter.get("/transfers/requests/seller/:sellerName", async (req, res, next) => {
  try {
    const sellerName = req.params.sellerName;
    const requests = await getTransferRequestsForSeller(sellerName);
    res.json(requests);
  } catch (err) {
    next(err);
  }
});

apiRouter.post("/transfers/requests/:requestId/approve", async (req, res, next) => {
  try {
    const result = await approveTransferRequest(req.params.requestId);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

apiRouter.post("/transfers/requests/:requestId/reject", async (req, res, next) => {
  try {
    const result = await rejectTransferRequest(req.params.requestId);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

apiRouter.post("/properties/:propertyId/transfer", async (req, res, next) => {
  try {
    const TransferOwnershipBody = z.object({
      newOwnerName: z.string().min(1),
      newOwnerContact: z.string().min(1),
    });
    const body = TransferOwnershipBody.parse(req.body);
    const result = await transferOwnership(req.params.propertyId, body.newOwnerName, body.newOwnerContact);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

apiRouter.get("/transactions", async (_req, res, next) => {
  try {
    const transactions = await getAllTransactions();
    res.json(transactions);
  } catch (err) {
    next(err);
  }
});

apiRouter.get("/transactions/purchase-history", async (req, res, next) => {
  try {
    const buyerName = z.string().min(1).parse(req.query.buyerName);
    const txs = await getPurchaseHistory(buyerName);
    res.json(txs);
  } catch (err) {
    next(err);
  }
});

apiRouter.get("/blocks", async (_req, res, next) => {
  try {
    const blocks = await getBlocks();
    res.json(blocks);
  } catch (err) {
    next(err);
  }
});

apiRouter.get("/chain/head", async (_req, res, next) => {
  try {
    const head = await getChainHead();
    res.json(head);
  } catch (err) {
    next(err);
  }
});

apiRouter.get("/chain/validate", async (_req, res, next) => {
  try {
    const result = await validateChain();
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// Useful for quick debugging when integrating with the UI.
apiRouter.get("/state", async (_req, res, next) => {
  try {
    const state = await getState();
    res.json({
      ...state,
      // Keep payload small by not duplicating full blocks if they get large.
      blocks: state.blocks,
    });
  } catch (err) {
    next(err);
  }
});

