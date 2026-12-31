"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.inngest = void 0;
const inngest_1 = require("inngest");
// Initialize the Inngest client with app ID
exports.inngest = new inngest_1.Inngest({
    id: "trip-planner-app",
    name: "AI Trip Planner",
    isDev: process.env.INNGEST_DEV === "1" || process.env.NODE_ENV !== "production",
});
