"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const dotenv = __importStar(require("dotenv"));
const Sentry = __importStar(require("@sentry/node"));
const express_2 = require("inngest/express");
const client_js_1 = require("./inngest/client.js");
const index_js_1 = require("./db/index.js");
const drizzle_orm_1 = require("drizzle-orm");
const trips_js_1 = require("./routes/trips.js");
const users_js_1 = require("./routes/users.js");
const assistant_js_1 = require("./routes/assistant.js");
const auth_js_1 = require("./routes/auth.js");
const webhooks_js_1 = require("./routes/webhooks.js");
const functions_js_1 = require("./inngest/functions.js");
dotenv.config();
// Sentry Observability
if (process.env.SENTRY_DSN) {
    Sentry.init({
        dsn: process.env.SENTRY_DSN,
        tracesSampleRate: 1.0,
    });
    console.log("🛡️ Sentry initialized for Backend API");
}
const app = (0, express_1.default)();
const PORT = process.env.PORT || 3000;
// Middleware
app.use((0, cors_1.default)());
app.use(express_1.default.json({
    limit: "15mb",
    verify: (req, _res, buf) => {
        req.rawBody = buf;
    },
}));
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
        const dbCheck = await index_js_1.db.execute((0, drizzle_orm_1.sql) `SELECT 1 as connected`);
        res.json({
            status: "healthy",
            timestamp: new Date().toISOString(),
            database: dbCheck ? "connected (Neon Postgres)" : "disconnected",
        });
    }
    catch (error) {
        res.status(500).json({
            status: "degraded",
            timestamp: new Date().toISOString(),
            database: "error",
            error: error.message,
        });
    }
});
// Inngest Background Worker Endpoint
app.use("/api/inngest", (0, express_2.serve)({
    client: client_js_1.inngest,
    functions: [
        functions_js_1.tripGenerateFunction,
        functions_js_1.tripRefineFunction,
        functions_js_1.syncUserCreated,
        functions_js_1.syncUserUpdated,
        functions_js_1.syncUserDeleted,
    ],
}));
// API Routes
app.use("/api/trips", trips_js_1.tripsRouter);
app.use("/api/users", users_js_1.usersRouter);
app.use("/api/assistant", assistant_js_1.assistantRouter);
app.use("/api/auth", auth_js_1.authRouter);
app.use("/api/webhooks", webhooks_js_1.webhooksRouter);
// Global Error Handler
app.use((err, _req, res, _next) => {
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
