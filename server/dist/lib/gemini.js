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
exports.genAI = exports.GEMINI_MODEL_NAME = void 0;
exports.getGeminiModel = getGeminiModel;
exports.getGeminiTextModel = getGeminiTextModel;
exports.setGenAIResponseAttributes = setGenAIResponseAttributes;
exports.buildGenAIStartAttributes = buildGenAIStartAttributes;
const generative_ai_1 = require("@google/generative-ai");
const dotenv = __importStar(require("dotenv"));
dotenv.config();
const apiKey = process.env.GEMINI_API_KEY || "";
if (!apiKey) {
    console.warn("WARNING: GEMINI_API_KEY is not set. Mock fallback will be used.");
}
exports.GEMINI_MODEL_NAME = "gemini-3.5-flash-lite";
exports.genAI = apiKey ? new generative_ai_1.GoogleGenerativeAI(apiKey) : null;
// Helper to get Gemini Flash model for JSON
function getGeminiModel() {
    if (!exports.genAI)
        return null;
    return exports.genAI.getGenerativeModel({
        model: exports.GEMINI_MODEL_NAME,
        generationConfig: {
            responseMimeType: "application/json",
            temperature: 0.7,
        },
    });
}
// Helper for text chat
function getGeminiTextModel() {
    if (!exports.genAI)
        return null;
    return exports.genAI.getGenerativeModel({
        model: exports.GEMINI_MODEL_NAME,
        generationConfig: {
            temperature: 0.7,
        },
    });
}
const MAX_GENAI_CONTENT_CHARS = 2000;
function isGenAIContentCaptureEnabled() {
    return process.env.SENTRY_GENAI_CAPTURE_CONTENT === "true";
}
function sanitizeGenAIText(text) {
    const redacted = text
        .replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, "[REDACTED_EMAIL]")
        .replace(/\bBearer\s+[A-Za-z0-9._-]+\b/gi, "Bearer [REDACTED_TOKEN]")
        .replace(/\b(?:sk|pk)_(?:test|live)_[A-Za-z0-9]+\b/g, "[REDACTED_KEY]")
        .replace(/\bAIza[0-9A-Za-z_-]{20,}\b/g, "[REDACTED_KEY]");
    if (redacted.length <= MAX_GENAI_CONTENT_CHARS) {
        return redacted;
    }
    return `${redacted.slice(0, MAX_GENAI_CONTENT_CHARS)}...[truncated]`;
}
function setGenAIResponseAttributes(span, outputText, usageMetadata, responseModel) {
    const modelName = responseModel || exports.GEMINI_MODEL_NAME;
    const attrs = {
        "gen_ai.response.model": modelName,
        "gen_ai.response.output_length": outputText.length,
    };
    if (isGenAIContentCaptureEnabled()) {
        const safeOutput = sanitizeGenAIText(outputText);
        attrs["gen_ai.response.text"] = safeOutput;
        attrs["gen_ai.output.messages"] = JSON.stringify([
            {
                role: "assistant",
                parts: [{ type: "text", content: safeOutput }],
            },
        ]);
    }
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
function buildGenAIStartAttributes(input, isAgentSpan) {
    const base = {
        "gen_ai.system": "gcp.gemini",
        "gen_ai.request.model": exports.GEMINI_MODEL_NAME,
        "gen_ai.operation.name": isAgentSpan ? "invoke_agent" : "chat",
        "gen_ai.request.input_length": input.userPrompt.length,
        "gen_ai.request.system_length": input.systemInstruction.length,
        "sentry.sdk_meta.gen_ai.input.messages.original_length": 1,
    };
    if (isGenAIContentCaptureEnabled()) {
        base["gen_ai.system_instructions"] = JSON.stringify([
            { type: "text", content: sanitizeGenAIText(input.systemInstruction) },
        ]);
        base["gen_ai.input.messages"] = JSON.stringify([
            { role: "user", content: sanitizeGenAIText(input.userPrompt) },
        ]);
    }
    if (isAgentSpan) {
        base["gen_ai.agent.name"] = input.agentName;
    }
    else if (input.isStreaming) {
        base["gen_ai.request.stream"] = true;
        base["gen_ai.response.streaming"] = true;
    }
    return base;
}
