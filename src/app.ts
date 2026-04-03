import express from "express";
import helmet from "helmet";
import cors from "cors";
import { env } from "./env";
import { apiRouter } from "./routes/api";
import { authRouter } from "./routes/auth";

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: env.CORS_ORIGIN,
      credentials: true,
    }),
  );

  app.use(express.json({ limit: "1mb" }));

  app.get("/", (_req, res) => res.json({ ok: true, service: "block-land-registry-backend" }));

  app.use("/api/auth", authRouter);
  app.use("/api", apiRouter);

  // Basic error handler for validation + unexpected errors.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    const message =
      err instanceof Error ? err.message : typeof err === "string" ? err : "Internal server error";
    res.status(400).json({ error: { message } });
  });

  return app;
}