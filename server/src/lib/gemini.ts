import { GoogleGenerativeAI } from "@google/generative-ai";
import * as dotenv from "dotenv";

dotenv.config();

const apiKey = process.env.GEMINI_API_KEY || "";

if (!apiKey) {
  console.warn("WARNING: GEMINI_API_KEY is not set. Mock fallback will be used.");
}

export const genAI = apiKey ? new GoogleGenerativeAI(apiKey) : null;

// Helper to get Gemini Flash model for JSON
export function getGeminiModel() {
  if (!genAI) return null;
  return genAI.getGenerativeModel({
    model: "gemini-3.5-flash-lite",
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
    model: "gemini-3.5-flash-lite",
    generationConfig: {
      temperature: 0.7,
    },
  });
}
