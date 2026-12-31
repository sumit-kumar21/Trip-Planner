import express from "express";
import cors from "cors";
import * as dotenv from "dotenv";
import * as Sentry from "@sentry/node";
import { serve } from "inngest/express";
import { inngest } from "./inngest/client.js";
import { db } from "./db/index.js";
import { sql } from "drizzle-orm";
import { tripsRouter } from "./routes/trips.js";
import { usersRouter } from "./routes/users.js";
import { assistantRouter } from "./routes/assistant.js";
import { authRouter } from "./routes/auth.js";
import { webhooksRouter } from "./routes/webhooks.js";
import {
  tripGenerateFunction,
  tripRefineFunction,
  syncUserCreated,
  syncUserUpdated,
  syncUserDeleted,
} from "./inngest/functions.js";

dotenv.config();

// Sentry Observability
if (process.env.SENTRY_DSN) {
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    tracesSampleRate: 1.0,
  });
  console.log("🛡️ Sentry initialized for Backend API");
}

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(
  express.json({
    limit: "15mb",
    verify: (req: any, _res, buf) => {
      req.rawBody = buf;
    },
  })
);

// Request Logging Middleware (ignore internal polling heartbeats)
app.use((req, res, next) => {
  const start = Date.now();
  res.on("finish", () => {
    // Hide high-frequency inngest heartbeat pings to keep terminal clean
    if (req.originalUrl.startsWith("/api/inngest") && req.method === "PUT") {
      return;
    }
    const duration = Date.now() - start;
    console.log(`📡 [${new Date().toLocaleTimeString()}] ${req.method} ${req.originalUrl} -> ${res.statusCode} (${duration}ms)`);
  });
  next();
});

// Health Check Endpoint
app.get("/health", async (_req, res) => {
  try {
    const dbCheck = await db.execute(sql`SELECT 1 as connected`);
    res.json({
      status: "healthy",
      timestamp: new Date().toISOString(),
      database: dbCheck ? "connected (Neon Postgres)" : "disconnected",
    });
  } catch (error: any) {
    res.status(500).json({
      status: "degraded",
      timestamp: new Date().toISOString(),
      database: "error",
      error: error.message,
    });
  }
});

// Inngest Background Worker Endpoint
app.use(
  "/api/inngest",
  serve({
    client: inngest,
    functions: [
      tripGenerateFunction,
      tripRefineFunction,
      syncUserCreated,
      syncUserUpdated,
      syncUserDeleted,
    ],
  })
);

// API Routes
app.use("/api/trips", tripsRouter);
app.use("/api/users", usersRouter);
app.use("/api/assistant", assistantRouter);
app.use("/api/auth", authRouter);
app.use("/api/webhooks", webhooksRouter);

// Global Error Handler
app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error("Unhandled server error:", err);
  if (process.env.SENTRY_DSN) {
    Sentry.captureException(err);
  }
  res.status(500).json({
    error: "Internal server error",
    message: err.message,
  });
});

app.listen(PORT, () => {
  console.log(`🚀 AI Trip Planner Server running on http://localhost:${PORT}`);
  console.log(`📡 Inngest endpoint available at http://localhost:${PORT}/api/inngest`);
});
