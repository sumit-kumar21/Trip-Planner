"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.usersRouter = void 0;
const express_1 = require("express");
const index_js_1 = require("../db/index.js");
const schema_js_1 = require("../db/schema.js");
const drizzle_orm_1 = require("drizzle-orm");
exports.usersRouter = (0, express_1.Router)();
// Sync user from Clerk to Neon Postgres
exports.usersRouter.post("/sync", async (req, res) => {
    try {
        const { clerkId, email, name, avatarUrl } = req.body;
        if (!clerkId) {
            return res.status(400).json({ error: "clerkId is required" });
        }
        // Check if user already exists
        const existing = await index_js_1.db.select().from(schema_js_1.users).where((0, drizzle_orm_1.eq)(schema_js_1.users.clerkId, clerkId));
        if (existing.length > 0) {
            const updated = await index_js_1.db
                .update(schema_js_1.users)
                .set({
                email: email || existing[0].email,
                name: name || existing[0].name,
                avatarUrl: avatarUrl || existing[0].avatarUrl,
                updatedAt: new Date(),
            })
                .where((0, drizzle_orm_1.eq)(schema_js_1.users.clerkId, clerkId))
                .returning();
            return res.json({ success: true, user: updated[0] });
        }
        // Create new user
        const newUser = await index_js_1.db
            .insert(schema_js_1.users)
            .values({
            clerkId,
            email,
            name,
            avatarUrl,
        })
            .returning();
        return res.status(201).json({ success: true, user: newUser[0] });
    }
    catch (error) {
        console.error("Error syncing user:", error);
        return res.status(500).json({ error: "Failed to sync user", details: error.message });
    }
});
// Get user profile & travel stats
exports.usersRouter.get("/:clerkId", async (req, res) => {
    try {
        const { clerkId } = req.params;
        const user = await index_js_1.db.query.users.findFirst({
            where: (0, drizzle_orm_1.eq)(schema_js_1.users.clerkId, clerkId),
            with: {
                trips: true,
            },
        });
        if (!user) {
            return res.status(404).json({ error: "User not found" });
        }
        const totalTrips = user.trips.length;
        const totalDays = user.trips.reduce((acc, t) => acc + (t.durationDays || 0), 0);
        // Unique countries estimation
        const uniqueDestinations = new Set(user.trips.map((t) => t.destination.split(",").pop()?.trim())).size;
        return res.json({
            user,
            stats: {
                totalTrips,
                totalDays,
                countriesVisited: Math.max(1, uniqueDestinations),
            },
        });
    }
    catch (error) {
        return res.status(500).json({ error: "Failed to fetch user", details: error.message });
    }
});
