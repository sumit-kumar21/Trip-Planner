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
Object.defineProperty(exports, "__esModule", { value: true });
exports.assistantRouter = void 0;
const express_1 = require("express");
const backend_1 = require("@clerk/backend");
const Sentry = __importStar(require("@sentry/node"));
const drizzle_orm_1 = require("drizzle-orm");
const index_js_1 = require("../db/index.js");
const schema_js_1 = require("../db/schema.js");
const gemini_js_1 = require("../lib/gemini.js");
exports.assistantRouter = (0, express_1.Router)();
const ASSISTANT_FALLBACK_REPLY = "I recommend checking out our Trip Planner to create an automatic day-by-day itinerary tailored to your budget and interests!";
const ASSISTANT_ERROR_REPLY = "I'd love to help! Could you share what kind of destination, budget, or travel style you have in mind?";
const ASSISTANT_SYSTEM_INSTRUCTION = "You are a knowledgeable, friendly, and enthusiastic AI travel assistant. Help the user with their travel question concisely (1-2 short friendly paragraphs max with practical tips).";
function buildAssistantPrompt(message) {
    return `${ASSISTANT_SYSTEM_INSTRUCTION} User question: "${message}"`;
}
function extractBearerCredential(req) {
    const authHeader = req.headers.authorization;
    if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
        const token = authHeader.slice(7).trim();
        if (token)
            return token;
    }
    const sessionHeader = req.headers["x-clerk-session-id"];
    if (typeof sessionHeader === "string" && sessionHeader.trim()) {
        return sessionHeader.trim();
    }
    return null;
}
async function requireAssistantAuth(req, res, next) {
    const secretKey = process.env.CLERK_SECRET_KEY;
    if (!secretKey) {
        return res.status(500).json({ error: "CLERK_SECRET_KEY is not configured" });
    }
    const credential = extractBearerCredential(req);
    if (!credential) {
        return res.status(401).json({ error: "Authentication required" });
    }
    try {
        if (/^sess_[A-Za-z0-9_-]+$/.test(credential)) {
            const clerk = (0, backend_1.createClerkClient)({ secretKey });
            const session = await clerk.sessions.getSession(credential);
            if (session.status !== "active" || !session.userId) {
                return res.status(401).json({ error: "Clerk session is not active" });
            }
            req.clerkId = session.userId;
            return next();
        }
        const payload = await (0, backend_1.verifyToken)(credential, { secretKey });
        if (!payload?.sub) {
            return res.status(401).json({ error: "Invalid authentication token" });
        }
        req.clerkId = payload.sub;
        return next();
    }
    catch (err) {
        console.warn("Assistant authentication failed:", err?.message);
        return res.status(401).json({ error: "Invalid or expired authentication credential" });
    }
}
exports.assistantRouter.use(requireAssistantAuth);
async function saveAssistantTurn(clerkId, userMessage, aiMessage) {
    if (!clerkId || !userMessage.trim() || !aiMessage.trim())
        return;
    try {
        const user = await index_js_1.db.query.users.findFirst({
            where: (0, drizzle_orm_1.eq)(schema_js_1.users.clerkId, clerkId),
            columns: { id: true },
        });
        const now = Date.now();
        await index_js_1.db.insert(schema_js_1.assistantMessages).values([
            {
                userId: user?.id ?? null,
                clerkId,
                sender: "user",
                text: userMessage.trim(),
                createdAt: new Date(now),
            },
            {
                userId: user?.id ?? null,
                clerkId,
                sender: "ai",
                text: aiMessage.trim(),
                createdAt: new Date(now + 1),
            },
        ]);
    }
    catch (err) {
        console.error("Failed to save assistant messages:", err);
        Sentry.captureException(err);
    }
}
exports.assistantRouter.get("/messages", async (req, res) => {
    try {
        const clerkId = req.clerkId;
        if (!clerkId) {
            return res.status(401).json({ error: "Authentication required" });
        }
        const rows = await index_js_1.db
            .select({
            id: schema_js_1.assistantMessages.id,
            sender: schema_js_1.assistantMessages.sender,
            text: schema_js_1.assistantMessages.text,
            createdAt: schema_js_1.assistantMessages.createdAt,
        })
            .from(schema_js_1.assistantMessages)
            .where((0, drizzle_orm_1.eq)(schema_js_1.assistantMessages.clerkId, clerkId))
            .orderBy((0, drizzle_orm_1.asc)(schema_js_1.assistantMessages.createdAt));
        return res.json({ messages: rows });
    }
    catch (error) {
        console.error("Error fetching assistant messages:", error);
        Sentry.captureException(error);
        return res.status(500).json({ error: "Failed to fetch messages" });
    }
});
exports.assistantRouter.delete("/messages", async (req, res) => {
    try {
        const clerkId = req.clerkId;
        if (!clerkId) {
            return res.status(401).json({ error: "Authentication required" });
        }
        const deleted = await index_js_1.db
            .delete(schema_js_1.assistantMessages)
            .where((0, drizzle_orm_1.eq)(schema_js_1.assistantMessages.clerkId, clerkId))
            .returning({ id: schema_js_1.assistantMessages.id });
        return res.json({ success: true, deletedCount: deleted.length });
    }
    catch (error) {
        console.error("Error deleting assistant messages:", error);
        Sentry.captureException(error);
        return res.status(500).json({ error: "Failed to delete messages" });
    }
});
exports.assistantRouter.post("/chat", async (req, res) => {
    const { message } = req.body || {};
    const clerkId = req.clerkId;
    try {
        console.log(`\n🤖 [AI Assistant] Received Question: "${message}"`);
        if (!message || !String(message).trim()) {
            return res.status(400).json({ error: "Message is required" });
        }
        const trimmedMessage = String(message).trim();
        const model = (0, gemini_js_1.getGeminiTextModel)();
        if (model) {
            console.log(`✨ [AI Assistant] Querying Gemini model (${gemini_js_1.GEMINI_MODEL_NAME})...`);
            const spanInput = {
                agentName: "Travel Companion",
                systemInstruction: ASSISTANT_SYSTEM_INSTRUCTION,
                userPrompt: trimmedMessage,
            };
            const reply = await Sentry.startSpan({
                op: "gen_ai.invoke_agent",
                name: "invoke_agent Travel Companion",
                attributes: (0, gemini_js_1.buildGenAIStartAttributes)(spanInput, true),
            }, async (agentSpan) => Sentry.startSpan({
                op: "gen_ai.chat",
                name: `chat ${gemini_js_1.GEMINI_MODEL_NAME}`,
                attributes: (0, gemini_js_1.buildGenAIStartAttributes)(spanInput, false),
            }, async (llmSpan) => {
                const response = await model.generateContent(buildAssistantPrompt(trimmedMessage));
                const text = response.response.text();
                const usage = response.response.usageMetadata;
                const modelVersion = response.response.modelVersion;
                (0, gemini_js_1.setGenAIResponseAttributes)(llmSpan, text, usage, modelVersion);
                (0, gemini_js_1.setGenAIResponseAttributes)(agentSpan, text, usage, modelVersion);
                return text;
            }));
            await saveAssistantTurn(clerkId, trimmedMessage, reply);
            console.log(`✅ [AI Assistant] Gemini Answer Generated successfully! (${reply.length} chars)\n`);
            return res.json({ reply });
        }
        console.log(`⚠️ [AI Assistant] Gemini model not configured, returning default advice.`);
        await saveAssistantTurn(clerkId, trimmedMessage, ASSISTANT_FALLBACK_REPLY);
        return res.json({ reply: ASSISTANT_FALLBACK_REPLY });
    }
    catch (error) {
        console.error("❌ [AI Assistant] Chat error:", error);
        Sentry.captureException(error);
        return res.json({ reply: ASSISTANT_ERROR_REPLY });
    }
});
exports.assistantRouter.post("/chat/stream", async (req, res) => {
    const { message } = req.body || {};
    const clerkId = req.clerkId;
    if (!message || !String(message).trim()) {
        return res.status(400).json({ error: "Message is required" });
    }
    const trimmedMessage = String(message).trim();
    console.log(`\n🤖 [AI Assistant Stream] Received Question: "${trimmedMessage}"`);
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Content-Encoding", "identity");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders();
    let clientDisconnected = false;
    res.on("close", () => {
        if (!res.writableEnded) {
            clientDisconnected = true;
        }
    });
    const writeEvent = (payload) => {
        if (clientDisconnected || res.writableEnded)
            return;
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
    };
    const spanInput = {
        agentName: "Travel Companion",
        systemInstruction: ASSISTANT_SYSTEM_INSTRUCTION,
        userPrompt: trimmedMessage,
        isStreaming: true,
    };
    await Sentry.startSpan({
        op: "gen_ai.invoke_agent",
        name: "invoke_agent Travel Companion",
        attributes: (0, gemini_js_1.buildGenAIStartAttributes)(spanInput, true),
    }, async (agentSpan) => {
        await Sentry.startSpan({
            op: "gen_ai.chat",
            name: `chat ${gemini_js_1.GEMINI_MODEL_NAME}`,
            attributes: (0, gemini_js_1.buildGenAIStartAttributes)(spanInput, false),
        }, async (llmSpan) => {
            let fullReply = "";
            try {
                const model = (0, gemini_js_1.getGeminiTextModel)();
                if (!model) {
                    fullReply = ASSISTANT_FALLBACK_REPLY;
                    writeEvent({ chunk: ASSISTANT_FALLBACK_REPLY });
                    await saveAssistantTurn(clerkId, trimmedMessage, fullReply);
                    writeEvent({ done: true });
                    res.end();
                    return;
                }
                const streamResult = await model.generateContentStream(buildAssistantPrompt(trimmedMessage));
                for await (const chunk of streamResult.stream) {
                    if (clientDisconnected)
                        break;
                    const text = chunk.text();
                    if (text) {
                        fullReply += text;
                        writeEvent({ chunk: text });
                    }
                }
                const aggregated = await streamResult.response.catch(() => null);
                const usage = aggregated?.usageMetadata;
                const modelVersion = aggregated?.modelVersion;
                (0, gemini_js_1.setGenAIResponseAttributes)(llmSpan, fullReply, usage, modelVersion);
                (0, gemini_js_1.setGenAIResponseAttributes)(agentSpan, fullReply, usage, modelVersion);
                if (fullReply.trim()) {
                    await saveAssistantTurn(clerkId, trimmedMessage, fullReply);
                }
                if (!clientDisconnected) {
                    writeEvent({ done: true });
                    res.end();
                }
                console.log(`✅ [AI Assistant Stream] Streamed ${fullReply.length} chars successfully!\n`);
            }
            catch (error) {
                console.error("❌ [AI Assistant Stream] Error:", error);
                Sentry.captureException(error);
                if (!clientDisconnected && fullReply.length === 0) {
                    fullReply = ASSISTANT_ERROR_REPLY;
                    writeEvent({ chunk: ASSISTANT_ERROR_REPLY });
                }
                if (!clientDisconnected && !res.writableEnded) {
                    writeEvent({ done: true });
                    res.end();
                }
            }
        });
    });
});
