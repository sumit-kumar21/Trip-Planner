import { Router, type Request, type Response, type NextFunction } from "express";
import { createClerkClient, verifyToken } from "@clerk/backend";
import * as Sentry from "@sentry/node";
import { asc, eq } from "drizzle-orm";
import { db } from "../db/index.js";
import { assistantMessages, users } from "../db/schema.js";
import {
  GEMINI_MODEL_NAME,
  buildGenAIStartAttributes,
  getGeminiTextModel,
  setGenAIResponseAttributes,
} from "../lib/gemini.js";

export const assistantRouter = Router();

interface AuthenticatedRequest extends Request {
  clerkId?: string;
}

const ASSISTANT_FALLBACK_REPLY =
  "I recommend checking out our Trip Planner to create an automatic day-by-day itinerary tailored to your budget and interests!";

const ASSISTANT_ERROR_REPLY =
  "I'd love to help! Could you share what kind of destination, budget, or travel style you have in mind?";

const ASSISTANT_SYSTEM_INSTRUCTION =
  "You are a knowledgeable, friendly, and enthusiastic AI travel assistant. Help the user with their travel question concisely (1-2 short friendly paragraphs max with practical tips).";

function buildAssistantPrompt(message: string): string {
  return `${ASSISTANT_SYSTEM_INSTRUCTION} User question: "${message}"`;
}

function extractBearerCredential(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }
  const sessionHeader = req.headers["x-clerk-session-id"];
  if (typeof sessionHeader === "string" && sessionHeader.trim()) {
    return sessionHeader.trim();
  }
  return null;
}

async function requireAssistantAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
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
      const clerk = createClerkClient({ secretKey });
      const session = await clerk.sessions.getSession(credential);
      if (session.status !== "active" || !session.userId) {
        return res.status(401).json({ error: "Clerk session is not active" });
      }
      req.clerkId = session.userId;
      return next();
    }

    const payload = await verifyToken(credential, { secretKey });
    if (!payload?.sub) {
      return res.status(401).json({ error: "Invalid authentication token" });
    }
    req.clerkId = payload.sub;
    return next();
  } catch (err) {
    console.warn("Assistant authentication failed:", (err as Error)?.message);
    return res.status(401).json({ error: "Invalid or expired authentication credential" });
  }
}

assistantRouter.use(requireAssistantAuth);

async function saveAssistantTurn(
  clerkId: string | undefined,
  userMessage: string,
  aiMessage: string
) {
  if (!clerkId || !userMessage.trim() || !aiMessage.trim()) return;
  try {
    const user = await db.query.users.findFirst({
      where: eq(users.clerkId, clerkId),
      columns: { id: true },
    });
    const now = Date.now();
    await db.insert(assistantMessages).values([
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
  } catch (err) {
    console.error("Failed to save assistant messages:", err);
    Sentry.captureException(err);
  }
}

assistantRouter.get("/messages", async (req: AuthenticatedRequest, res) => {
  try {
    const clerkId = req.clerkId;
    if (!clerkId) {
      return res.status(401).json({ error: "Authentication required" });
    }

    const rows = await db
      .select({
        id: assistantMessages.id,
        sender: assistantMessages.sender,
        text: assistantMessages.text,
        createdAt: assistantMessages.createdAt,
      })
      .from(assistantMessages)
      .where(eq(assistantMessages.clerkId, clerkId))
      .orderBy(asc(assistantMessages.createdAt));

    return res.json({ messages: rows });
  } catch (error: any) {
    console.error("Error fetching assistant messages:", error);
    Sentry.captureException(error);
    return res.status(500).json({ error: "Failed to fetch messages" });
  }
});

assistantRouter.delete("/messages", async (req: AuthenticatedRequest, res) => {
  try {
    const clerkId = req.clerkId;
    if (!clerkId) {
      return res.status(401).json({ error: "Authentication required" });
    }

    const deleted = await db
      .delete(assistantMessages)
      .where(eq(assistantMessages.clerkId, clerkId))
      .returning({ id: assistantMessages.id });

    return res.json({ success: true, deletedCount: deleted.length });
  } catch (error: any) {
    console.error("Error deleting assistant messages:", error);
    Sentry.captureException(error);
    return res.status(500).json({ error: "Failed to delete messages" });
  }
});

assistantRouter.post("/chat", async (req: AuthenticatedRequest, res) => {
  const { message } = req.body || {};
  const clerkId = req.clerkId;
  try {
    console.log(`\n🤖 [AI Assistant] Received Question: "${message}"`);
    if (!message || !String(message).trim()) {
      return res.status(400).json({ error: "Message is required" });
    }

    const trimmedMessage = String(message).trim();
    const model = getGeminiTextModel();

    if (model) {
      console.log(`✨ [AI Assistant] Querying Gemini model (${GEMINI_MODEL_NAME})...`);
      const spanInput = {
        agentName: "Travel Companion",
        systemInstruction: ASSISTANT_SYSTEM_INSTRUCTION,
        userPrompt: trimmedMessage,
      };

      const reply = await Sentry.startSpan(
        {
          op: "gen_ai.invoke_agent",
          name: "invoke_agent Travel Companion",
          attributes: buildGenAIStartAttributes(spanInput, true),
        },
        async (agentSpan) =>
          Sentry.startSpan(
            {
              op: "gen_ai.chat",
              name: `chat ${GEMINI_MODEL_NAME}`,
              attributes: buildGenAIStartAttributes(spanInput, false),
            },
            async (llmSpan) => {
              const response = await model.generateContent(buildAssistantPrompt(trimmedMessage));
              const text = response.response.text();
              const usage = response.response.usageMetadata;
              const modelVersion = (response.response as any).modelVersion;
              setGenAIResponseAttributes(llmSpan, text, usage, modelVersion);
              setGenAIResponseAttributes(agentSpan, text, usage, modelVersion);
              return text;
            }
          )
      );

      await saveAssistantTurn(clerkId, trimmedMessage, reply);
      console.log(`✅ [AI Assistant] Gemini Answer Generated successfully! (${reply.length} chars)\n`);
      return res.json({ reply });
    }

    console.log(`⚠️ [AI Assistant] Gemini model not configured, returning default advice.`);
    await saveAssistantTurn(clerkId, trimmedMessage, ASSISTANT_FALLBACK_REPLY);
    return res.json({ reply: ASSISTANT_FALLBACK_REPLY });
  } catch (error: any) {
    console.error("❌ [AI Assistant] Chat error:", error);
    Sentry.captureException(error);
    return res.json({ reply: ASSISTANT_ERROR_REPLY });
  }
});

assistantRouter.post("/chat/stream", async (req: AuthenticatedRequest, res) => {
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

  const writeEvent = (payload: Record<string, unknown>) => {
    if (clientDisconnected || res.writableEnded) return;
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  };

  const spanInput = {
    agentName: "Travel Companion",
    systemInstruction: ASSISTANT_SYSTEM_INSTRUCTION,
    userPrompt: trimmedMessage,
    isStreaming: true,
  };

  await Sentry.startSpan(
    {
      op: "gen_ai.invoke_agent",
      name: "invoke_agent Travel Companion",
      attributes: buildGenAIStartAttributes(spanInput, true),
    },
    async (agentSpan) => {
      await Sentry.startSpan(
        {
          op: "gen_ai.chat",
          name: `chat ${GEMINI_MODEL_NAME}`,
          attributes: buildGenAIStartAttributes(spanInput, false),
        },
        async (llmSpan) => {
          let fullReply = "";
          try {
            const model = getGeminiTextModel();
            if (!model) {
              fullReply = ASSISTANT_FALLBACK_REPLY;
              writeEvent({ chunk: ASSISTANT_FALLBACK_REPLY });
              await saveAssistantTurn(clerkId, trimmedMessage, fullReply);
              writeEvent({ done: true });
              res.end();
              return;
            }

            const streamResult = await model.generateContentStream(
              buildAssistantPrompt(trimmedMessage)
            );

            for await (const chunk of streamResult.stream) {
              if (clientDisconnected) break;
              const text = chunk.text();
              if (text) {
                fullReply += text;
                writeEvent({ chunk: text });
              }
            }

            const aggregated = await streamResult.response.catch(() => null);
            const usage = aggregated?.usageMetadata;
            const modelVersion = (aggregated as any)?.modelVersion;
            setGenAIResponseAttributes(llmSpan, fullReply, usage, modelVersion);
            setGenAIResponseAttributes(agentSpan, fullReply, usage, modelVersion);

            if (fullReply.trim()) {
              await saveAssistantTurn(clerkId, trimmedMessage, fullReply);
            }

            if (!clientDisconnected) {
              writeEvent({ done: true });
              res.end();
            }
            console.log(`✅ [AI Assistant Stream] Streamed ${fullReply.length} chars successfully!\n`);
          } catch (error: any) {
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
        }
      );
    }
  );
});
