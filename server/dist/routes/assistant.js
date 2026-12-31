"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.assistantRouter = void 0;
const express_1 = require("express");
const gemini_js_1 = require("../lib/gemini.js");
exports.assistantRouter = (0, express_1.Router)();
exports.assistantRouter.post("/chat", async (req, res) => {
    try {
        const { message } = req.body;
        console.log(`\n🤖 [AI Assistant] Received Question: "${message}"`);
        if (!message) {
            return res.status(400).json({ error: "Message is required" });
        }
        const model = (0, gemini_js_1.getGeminiTextModel)();
        if (model) {
            console.log(`✨ [AI Assistant] Querying Gemini model (gemini-3.5-flash-lite)...`);
            const response = await model.generateContent(`You are a knowledgeable, friendly, and enthusiastic AI travel assistant. Help the user with their travel question concisely (1-2 short friendly paragraphs max with practical tips). User question: "${message}"`);
            const reply = response.response.text();
            console.log(`✅ [AI Assistant] Gemini Answer Generated successfully! (${reply.length} chars)\n`);
            return res.json({ reply });
        }
        console.log(`⚠️ [AI Assistant] Gemini model not configured, returning default advice.`);
        return res.json({
            reply: `I recommend checking out our Trip Planner to create an automatic day-by-day itinerary tailored to your budget and interests!`,
        });
    }
    catch (error) {
        console.error("❌ [AI Assistant] Chat error:", error);
        return res.json({
            reply: `I'd love to help! Could you share what kind of destination, budget, or travel style you have in mind?`,
        });
    }
});
