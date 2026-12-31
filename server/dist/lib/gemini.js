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
exports.genAI = void 0;
exports.getGeminiModel = getGeminiModel;
exports.getGeminiTextModel = getGeminiTextModel;
const generative_ai_1 = require("@google/generative-ai");
const dotenv = __importStar(require("dotenv"));
dotenv.config();
const apiKey = process.env.GEMINI_API_KEY || "";
if (!apiKey) {
    console.warn("WARNING: GEMINI_API_KEY is not set. Mock fallback will be used.");
}
exports.genAI = apiKey ? new generative_ai_1.GoogleGenerativeAI(apiKey) : null;
// Helper to get Gemini Flash model for JSON
function getGeminiModel() {
    if (!exports.genAI)
        return null;
    return exports.genAI.getGenerativeModel({
        model: "gemini-3.5-flash-lite",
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
        model: "gemini-3.5-flash-lite",
        generationConfig: {
            temperature: 0.7,
        },
    });
}
