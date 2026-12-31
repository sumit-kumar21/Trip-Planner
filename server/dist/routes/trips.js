"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.tripsRouter = void 0;
const express_1 = require("express");
const index_js_1 = require("../db/index.js");
const schema_js_1 = require("../db/schema.js");
const drizzle_orm_1 = require("drizzle-orm");
const client_js_1 = require("../inngest/client.js");
const functions_js_1 = require("../inngest/functions.js");
const imagekit_js_1 = require("../lib/imagekit.js");
exports.tripsRouter = (0, express_1.Router)();
async function ensureTripCoverImage(trip) {
    const needsRefresh = !trip.coverImageUrl ||
        trip.coverImageUrl.includes("ik.imagekit.io/kecd9eczf/tr:");
    if (!needsRefresh)
        return trip;
    const freshUrl = await (0, imagekit_js_1.getDestinationCover)(trip.destination);
    if (freshUrl && freshUrl !== trip.coverImageUrl) {
        await index_js_1.db
            .update(schema_js_1.trips)
            .set({ coverImageUrl: freshUrl })
            .where((0, drizzle_orm_1.eq)(schema_js_1.trips.id, trip.id));
        return { ...trip, coverImageUrl: freshUrl };
    }
    return trip;
}
// 1. Generate a new Trip (Triggers Inngest background job)
exports.tripsRouter.post("/generate", async (req, res) => {
    try {
        const { clerkId, destination, startDate, endDate, durationDays = 3, travelersCount = 1, budgetLevel = "Comfort", travelPace = "Balanced", interests = [], } = req.body;
        if (!destination) {
            return res.status(400).json({ error: "Destination is required" });
        }
        // Optional user lookup
        let userId = null;
        if (clerkId) {
            const user = await index_js_1.db.query.users.findFirst({
                where: (0, drizzle_orm_1.eq)(schema_js_1.users.clerkId, clerkId),
            });
            if (user)
                userId = user.id;
        }
        // Insert pending trip record in Neon DB
        const [newTrip] = await index_js_1.db
            .insert(schema_js_1.trips)
            .values({
            userId,
            clerkId,
            destination,
            startDate,
            endDate,
            durationDays: Number(durationDays),
            travelersCount: Number(travelersCount),
            budgetLevel,
            travelPace,
            interests,
            status: "generating",
        })
            .returning();
        // Trigger Inngest event
        try {
            await client_js_1.inngest.send({
                name: "trip.generate",
                data: {
                    tripId: newTrip.id,
                    destination,
                    startDate,
                    endDate,
                    durationDays: Number(durationDays),
                    travelersCount: Number(travelersCount),
                    budgetLevel,
                    travelPace,
                    interests,
                },
            });
        }
        catch (inngestErr) {
            console.warn("Inngest dispatch note:", inngestErr);
        }
        // Direct background worker execution ensures generation finishes even without inngest-cli
        (0, functions_js_1.processTripGenerationDirect)({
            tripId: newTrip.id,
            destination,
            durationDays: Number(durationDays),
            travelersCount: Number(travelersCount),
            budgetLevel,
            travelPace,
            interests: interests || [],
        }).catch((err) => console.error("Direct generation fallback error:", err));
        return res.status(201).json({
            success: true,
            tripId: newTrip.id,
            status: "generating",
        });
    }
    catch (error) {
        console.error("Error creating trip:", error);
        return res.status(500).json({ error: "Failed to create trip", details: error.message });
    }
});
// 2. Poll trip status (for Mobile Loading Screen)
exports.tripsRouter.get("/:id/status", async (req, res) => {
    try {
        const { id } = req.params;
        const trip = await index_js_1.db.query.trips.findFirst({
            where: (0, drizzle_orm_1.eq)(schema_js_1.trips.id, id),
            columns: {
                id: true,
                status: true,
                errorMessage: true,
            },
        });
        if (!trip) {
            return res.status(404).json({ error: "Trip not found" });
        }
        return res.json({ id: trip.id, status: trip.status, error: trip.errorMessage });
    }
    catch (error) {
        return res.status(500).json({ error: "Failed to check status", details: error.message });
    }
});
// 3. Get full Trip Details with days & activities
exports.tripsRouter.get("/:id", async (req, res) => {
    try {
        const { id } = req.params;
        const trip = await index_js_1.db.query.trips.findFirst({
            where: (0, drizzle_orm_1.eq)(schema_js_1.trips.id, id),
            with: {
                days: {
                    with: {
                        activities: true,
                    },
                },
            },
        });
        if (!trip) {
            return res.status(404).json({ error: "Trip not found" });
        }
        const tripWithCover = await ensureTripCoverImage(trip);
        const updatedTrip = await (0, functions_js_1.ensureTripBudgetAndStays)(tripWithCover);
        return res.json({ trip: updatedTrip });
    }
    catch (error) {
        console.error("Error fetching trip:", error);
        return res.status(500).json({ error: "Failed to fetch trip", details: error.message });
    }
});
// 4. List trips for a user (or all trips for demo feed)
exports.tripsRouter.get("/", async (req, res) => {
    try {
        const { clerkId } = req.query;
        const query = clerkId
            ? index_js_1.db.query.trips.findMany({
                where: (0, drizzle_orm_1.eq)(schema_js_1.trips.clerkId, String(clerkId)),
                orderBy: [(0, drizzle_orm_1.desc)(schema_js_1.trips.createdAt)],
                limit: 20,
            })
            : index_js_1.db.query.trips.findMany({
                orderBy: [(0, drizzle_orm_1.desc)(schema_js_1.trips.createdAt)],
                limit: 20,
            });
        const userTrips = await query;
        const updatedTrips = await Promise.all(userTrips.map(async (t) => {
            const withCover = await ensureTripCoverImage(t);
            const withBudget = await (0, functions_js_1.ensureTripBudgetAndStays)(withCover);
            if (withBudget.budgetBreakdown?.totalPerPerson &&
                withBudget.totalEstimatedCost !== withBudget.budgetBreakdown.totalPerPerson) {
                const syncedTotal = withBudget.budgetBreakdown.totalPerPerson;
                await index_js_1.db
                    .update(schema_js_1.trips)
                    .set({ totalEstimatedCost: syncedTotal })
                    .where((0, drizzle_orm_1.eq)(schema_js_1.trips.id, withBudget.id));
                return { ...withBudget, totalEstimatedCost: syncedTotal };
            }
            return withBudget;
        }));
        return res.json({ trips: updatedTrips });
    }
    catch (error) {
        return res.status(500).json({ error: "Failed to fetch trips", details: error.message });
    }
});
// 5. Refine an existing trip with AI
exports.tripsRouter.post("/:id/refine", async (req, res) => {
    try {
        const { id } = req.params;
        const { refinementPrompt } = req.body;
        if (!refinementPrompt) {
            return res.status(400).json({ error: "refinementPrompt is required" });
        }
        await client_js_1.inngest.send({
            name: "trip.refine",
            data: {
                tripId: id,
                refinementPrompt,
            },
        });
        return res.json({ success: true, message: "Refinement started" });
    }
    catch (error) {
        return res.status(500).json({ error: "Failed to refine trip", details: error.message });
    }
});
// 6. Delete a trip by ID (cascades to itinerary_days & activities, and cleans up ImageKit cover)
exports.tripsRouter.delete("/:id", async (req, res) => {
    try {
        const { id } = req.params;
        const deleted = await index_js_1.db
            .delete(schema_js_1.trips)
            .where((0, drizzle_orm_1.eq)(schema_js_1.trips.id, id))
            .returning({ id: schema_js_1.trips.id, coverImageUrl: schema_js_1.trips.coverImageUrl });
        if (!deleted.length) {
            return res.status(404).json({ error: "Trip not found" });
        }
        await (0, imagekit_js_1.deleteImageFromImageKitByUrl)(deleted[0].coverImageUrl);
        return res.json({ success: true, deletedId: deleted[0].id });
    }
    catch (error) {
        console.error("Error deleting trip:", error);
        return res.status(500).json({ error: "Failed to delete trip", details: error.message });
    }
});
// 7. Update trip cover image (uploads to ImageKit or resets to default destination photo)
exports.tripsRouter.patch("/:id/cover", async (req, res) => {
    try {
        const { id } = req.params;
        const { imageBase64, mimeType, reset } = req.body;
        const existing = await index_js_1.db.query.trips.findFirst({
            where: (0, drizzle_orm_1.eq)(schema_js_1.trips.id, id),
            columns: { id: true, destination: true, coverImageUrl: true },
        });
        if (!existing) {
            return res.status(404).json({ error: "Trip not found" });
        }
        if (reset) {
            const defaultUrl = await (0, imagekit_js_1.getDestinationCover)(existing.destination);
            await index_js_1.db
                .update(schema_js_1.trips)
                .set({
                coverImageUrl: defaultUrl,
                updatedAt: new Date(),
            })
                .where((0, drizzle_orm_1.eq)(schema_js_1.trips.id, id));
            if (existing.coverImageUrl && existing.coverImageUrl !== defaultUrl) {
                await (0, imagekit_js_1.deleteImageFromImageKitByUrl)(existing.coverImageUrl);
            }
            return res.json({ success: true, coverImageUrl: defaultUrl });
        }
        if (!imageBase64) {
            return res.status(400).json({ error: "imageBase64 is required" });
        }
        const ext = mimeType?.includes("png") ? "png" : "jpg";
        const fileName = `trip-${id}-${Date.now()}.${ext}`;
        const optimizedUrl = await (0, imagekit_js_1.uploadTripCoverToImageKit)(imageBase64, fileName, mimeType || "image/jpeg");
        await index_js_1.db
            .update(schema_js_1.trips)
            .set({
            coverImageUrl: optimizedUrl,
            updatedAt: new Date(),
        })
            .where((0, drizzle_orm_1.eq)(schema_js_1.trips.id, id));
        if (existing.coverImageUrl && existing.coverImageUrl !== optimizedUrl) {
            await (0, imagekit_js_1.deleteImageFromImageKitByUrl)(existing.coverImageUrl);
        }
        return res.json({ success: true, coverImageUrl: optimizedUrl });
    }
    catch (error) {
        console.error("Error updating trip cover:", error);
        return res.status(500).json({ error: "Failed to update cover image", details: error.message });
    }
});
