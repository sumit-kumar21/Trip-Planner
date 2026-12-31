import { GoogleGenerativeAI, type UsageMetadata } from "@google/generative-ai";
import * as Sentry from "@sentry/node";
import * as dotenv from "dotenv";

dotenv.config();

const apiKey = process.env.GEMINI_API_KEY || "";

if (!apiKey) {
  console.warn("WARNING: GEMINI_API_KEY is not set. Mock fallback will be used.");
}

export const GEMINI_MODEL_NAME = "gemini-3.5-flash-lite";
export const genAI = apiKey ? new GoogleGenerativeAI(apiKey) : null;

// Helper to get Gemini Flash model for JSON
export function getGeminiModel() {
  if (!genAI) return null;
  return genAI.getGenerativeModel({
    model: GEMINI_MODEL_NAME,
    generationConfig: {
      responseMimeType: "application/json",
      temperature: 0.7,
    },
  });
}

// Helper for text chat
export function getGeminiTextModel() {
  if (!genAI) return null;
  return genAI.getGenerativeModel({
    model: GEMINI_MODEL_NAME,
    generationConfig: {
      temperature: 0.7,
    },
  });
}

export interface GenAISpanInput {
  agentName: string;
  systemInstruction: string;
  userPrompt: string;
  isStreaming?: boolean;
}

export function setGenAIResponseAttributes(
  span: Sentry.Span,
  outputText: string,
  usageMetadata?: UsageMetadata,
  responseModel?: string
) {
  const modelName = responseModel || GEMINI_MODEL_NAME;
  const attrs: Record<string, string | number | boolean> = {
    "gen_ai.response.model": modelName,
    "gen_ai.response.text": outputText,
    "gen_ai.output.messages": JSON.stringify([
      {
        role: "assistant",
        parts: [{ type: "text", content: outputText }],
      },
    ]),
  };

  if (usageMetadata) {
    if (typeof usageMetadata.promptTokenCount === "number") {
      attrs["gen_ai.usage.input_tokens"] = usageMetadata.promptTokenCount;
    }
    if (typeof usageMetadata.candidatesTokenCount === "number") {
      attrs["gen_ai.usage.output_tokens"] = usageMetadata.candidatesTokenCount;
    }
    if (typeof usageMetadata.totalTokenCount === "number") {
      attrs["gen_ai.usage.total_tokens"] = usageMetadata.totalTokenCount;
    }
  }

  span.setAttributes(attrs);
}

export function buildGenAIStartAttributes(input: GenAISpanInput, isAgentSpan: boolean) {
  const base: Record<string, string | number | boolean> = {
    "gen_ai.system": "gcp.gemini",
    "gen_ai.request.model": GEMINI_MODEL_NAME,
    "gen_ai.operation.name": isAgentSpan ? "invoke_agent" : "chat",
    "gen_ai.system_instructions": JSON.stringify([
      { type: "text", content: input.systemInstruction },
    ]),
    "gen_ai.input.messages": JSON.stringify([
      { role: "user", content: input.userPrompt },
    ]),
    "sentry.sdk_meta.gen_ai.input.messages.original_length": 1,
  };

  if (isAgentSpan) {
    base["gen_ai.agent.name"] = input.agentName;
  } else if (input.isStreaming) {
    base["gen_ai.request.stream"] = true;
    base["gen_ai.response.streaming"] = true;
  }

  return base;
}
