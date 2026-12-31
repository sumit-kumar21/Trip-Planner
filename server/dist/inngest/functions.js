"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.syncUserFunction = exports.syncUserDeleted = exports.syncUserUpdated = exports.syncUserCreated = exports.tripRefineFunction = exports.tripGenerateFunction = void 0;
exports.processTripGenerationDirect = processTripGenerationDirect;
const client_js_1 = require("./client.js");
const index_js_1 = require("../db/index.js");
const schema_js_1 = require("../db/schema.js");
const drizzle_orm_1 = require("drizzle-orm");
const gemini_js_1 = require("../lib/gemini.js");
const imagekit_js_1 = require("../lib/imagekit.js");
const KNOWN_DESTINATION_COORDS = {
    patna: { lat: 25.5941, lng: 85.1376 },
    bihar: { lat: 25.5941, lng: 85.1376 },
    delhi: { lat: 28.6139, lng: 77.209 },
    "new delhi": { lat: 28.6139, lng: 77.209 },
    mumbai: { lat: 19.076, lng: 72.8777 },
    bengaluru: { lat: 12.9716, lng: 77.5946 },
    bangalore: { lat: 12.9716, lng: 77.5946 },
    jaipur: { lat: 26.9124, lng: 75.7873 },
    goa: { lat: 15.2993, lng: 74.124 },
    kolkata: { lat: 22.5726, lng: 88.3639 },
    varanasi: { lat: 25.3176, lng: 82.9739 },
    agra: { lat: 27.1767, lng: 78.0081 },
    udaipur: { lat: 24.5854, lng: 73.7125 },
    hyderabad: { lat: 17.385, lng: 78.4867 },
    chennai: { lat: 13.0827, lng: 80.2707 },
    bali: { lat: -8.5194, lng: 115.2632 },
    tokyo: { lat: 35.6762, lng: 139.6503 },
    kyoto: { lat: 35.0116, lng: 135.7681 },
    paris: { lat: 48.8566, lng: 2.3522 },
    istanbul: { lat: 41.0082, lng: 28.9784 },
    santorini: { lat: 36.3932, lng: 25.4615 },
    london: { lat: 51.5072, lng: -0.1276 },
    "new york": { lat: 40.7128, lng: -74.006 },
    dubai: { lat: 25.2048, lng: 55.2708 },
    singapore: { lat: 1.3521, lng: 103.8198 },
    bangkok: { lat: 13.7563, lng: 100.5018 },
    rome: { lat: 41.9028, lng: 12.4964 },
    barcelona: { lat: 41.3874, lng: 2.1686 },
};
const activeTripGenerations = new Map();
function haversineDistanceKm(a, b) {
    const toRad = (deg) => (deg * Math.PI) / 180;
    const earthRadiusKm = 6371;
    const dLat = toRad(b.lat - a.lat);
    const dLng = toRad(b.lng - a.lng);
    const h = Math.sin(dLat / 2) ** 2 +
        Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
    return 2 * earthRadiusKm * Math.asin(Math.min(1, Math.sqrt(h)));
}
async function geocodeDestination(destination) {
    const normalized = destination.split(",")[0].trim().toLowerCase();
    if (KNOWN_DESTINATION_COORDS[normalized]) {
        return KNOWN_DESTINATION_COORDS[normalized];
    }
    try {
        const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(destination)}&format=json&limit=1`;
        const res = await fetch(url, {
            headers: { "User-Agent": "TripPlannerApp/1.0" },
            signal: AbortSignal.timeout(4000),
        });
        if (res.ok) {
            const results = (await res.json());
            if (results?.length && results[0].lat && results[0].lon) {
                const lat = parseFloat(results[0].lat);
                const lng = parseFloat(results[0].lon);
                if (Number.isFinite(lat) && Number.isFinite(lng)) {
                    return { lat, lng };
                }
            }
        }
    }
    catch (err) {
        console.warn(`Geocoding lookup failed for "${destination}":`, err);
    }
    return null;
}
function getLocalOffsetCoords(center, dayNumber, slotIndex) {
    const offsets = [
        { lat: 0.006, lng: -0.008 },
        { lat: -0.005, lng: 0.009 },
        { lat: 0.011, lng: 0.005 },
    ];
    const base = offsets[slotIndex % offsets.length];
    const dayShift = ((dayNumber - 1) % 5) * 0.003;
    return {
        lat: Number((center.lat + base.lat + dayShift).toFixed(4)),
        lng: Number((center.lng + base.lng - dayShift * 0.5).toFixed(4)),
    };
}
function sanitizeActivityCoords(rawLat, rawLng, center, dayNumber, slotIndex) {
    const lat = rawLat !== null && rawLat !== undefined && rawLat !== "" ? parseFloat(String(rawLat)) : NaN;
    const lng = rawLng !== null && rawLng !== undefined && rawLng !== "" ? parseFloat(String(rawLng)) : NaN;
    const isValid = Number.isFinite(lat) &&
        Number.isFinite(lng) &&
        lat >= -90 &&
        lat <= 90 &&
        lng >= -180 &&
        lng <= 180 &&
        !(lat === 0 && lng === 0);
    if (isValid) {
        if (!center || haversineDistanceKm(center, { lat, lng }) <= 250) {
            return { latitude: String(lat), longitude: String(lng) };
        }
    }
    if (center) {
        const local = getLocalOffsetCoords(center, dayNumber, slotIndex);
        return { latitude: String(local.lat), longitude: String(local.lng) };
    }
    return { latitude: null, longitude: null };
}
// Helper for generating fallback itinerary data if Gemini key has an issue or quota delay
function createFallbackItinerary(destination, durationDays, budgetLevel, centerCoords) {
    const days = [];
    const baseBudget = budgetLevel === "Budget" ? 40 : budgetLevel === "Luxury" ? 250 : 100;
    for (let i = 1; i <= durationDays; i++) {
        const morningCoords = centerCoords ? getLocalOffsetCoords(centerCoords, i, 0) : null;
        const afternoonCoords = centerCoords ? getLocalOffsetCoords(centerCoords, i, 1) : null;
        const eveningCoords = centerCoords ? getLocalOffsetCoords(centerCoords, i, 2) : null;
        days.push({
            dayNumber: i,
            themeTitle: i === 1 ? `Arrival & Exploring ${destination} Highlights` : `Cultural Discovery & Local Landmarks`,
            activities: [
                {
                    timeSlot: "morning",
                    title: `Iconic Landmark Tour in ${destination}`,
                    description: `Start the day visiting the most celebrated sights, discovering historic architecture and morning vibrant streets.`,
                    cost: Math.round(baseBudget * 0.3),
                    locationName: `${destination} Central Area`,
                    latitude: morningCoords ? String(morningCoords.lat) : null,
                    longitude: morningCoords ? String(morningCoords.lng) : null,
                },
                {
                    timeSlot: "afternoon",
                    title: `Local Culinary Experience & Market Walk`,
                    description: `Taste signature regional dishes, artisan street bites, and explore bustling craft shops.`,
                    cost: Math.round(baseBudget * 0.4),
                    locationName: `${destination} Traditional Market`,
                    latitude: afternoonCoords ? String(afternoonCoords.lat) : null,
                    longitude: afternoonCoords ? String(afternoonCoords.lng) : null,
                },
                {
                    timeSlot: "evening",
                    title: `Sunset Viewpoint & Dining`,
                    description: `Wind down with breathtaking sunset panoramas followed by a cozy dinner featuring local ambiance.`,
                    cost: Math.round(baseBudget * 0.3),
                    locationName: `${destination} Panorama Spot`,
                    latitude: eveningCoords ? String(eveningCoords.lat) : null,
                    longitude: eveningCoords ? String(eveningCoords.lng) : null,
                },
            ],
        });
    }
    return {
        totalEstimatedCost: baseBudget * durationDays,
        days,
    };
}
async function processTripGenerationDirect(data) {
    const existingRun = activeTripGenerations.get(data.tripId);
    if (existingRun) {
        return existingRun;
    }
    const runPromise = runTripGeneration(data).finally(() => {
        activeTripGenerations.delete(data.tripId);
    });
    activeTripGenerations.set(data.tripId, runPromise);
    return runPromise;
}
async function runTripGeneration(data) {
    const { tripId, destination, durationDays, travelersCount, budgetLevel, travelPace, interests = [] } = data;
    try {
        const existing = await index_js_1.db.query.trips.findFirst({
            where: (0, drizzle_orm_1.eq)(schema_js_1.trips.id, tripId),
        });
        if (!existing || existing.status === "completed") {
            return; // Already processed or deleted
        }
        const [centerCoords, coverImageUrl] = await Promise.all([
            geocodeDestination(destination),
            (0, imagekit_js_1.getDestinationCover)(destination),
        ]);
        let itineraryData = null;
        const model = (0, gemini_js_1.getGeminiModel)();
        if (model) {
            const prompt = `
You are an expert world-class travel planner. Create a detailed, day-by-day travel itinerary for:
- Destination: ${destination}
- Duration: ${durationDays} days
- Travelers: ${travelersCount}
- Budget Tier: ${budgetLevel} (Budget, Comfort, or Luxury)
- Pace: ${travelPace} (Relaxed, Balanced, or Fast-paced)
- Interests: ${interests.join(", ") || "General sightseeing, local food, culture"}

Respond STRICTLY with a valid JSON object matching this exact schema:
{
  "totalEstimatedCost": number (in USD for all travelers),
  "days": [
    {
      "dayNumber": number (1 to ${durationDays}),
      "themeTitle": string (e.g. "Cultural Exploration & Historic Landmarks"),
      "activities": [
        {
          "timeSlot": "morning" | "afternoon" | "evening",
          "title": string (concise name of activity),
          "description": string (engaging 1-2 sentence description),
          "cost": number (estimated cost in USD per person),
          "locationName": string (specific place or neighborhood name in ${destination}),
          "latitude": string (accurate latitude of that place in ${destination} as a decimal string),
          "longitude": string (accurate longitude of that place in ${destination} as a decimal string)
        }
      ]
    }
  ]
}
Include ALL ${durationDays} days (the "days" array MUST have exactly ${durationDays} items with dayNumber 1 through ${durationDays}) and exactly 3 activities per day (one morning, one afternoon, one evening).
`;
            try {
                const response = await model.generateContent(prompt);
                const text = response.response.text();
                itineraryData = JSON.parse(text);
            }
            catch (err) {
                console.error("Gemini generation error, falling back:", err);
            }
        }
        if (!itineraryData || !itineraryData.days || itineraryData.days.length === 0) {
            itineraryData = createFallbackItinerary(destination, durationDays, budgetLevel, centerCoords);
        }
        // Guarantee exact durationDays count even if AI returned fewer days
        if (itineraryData.days.length < durationDays) {
            const fallback = createFallbackItinerary(destination, durationDays, budgetLevel, centerCoords);
            const existingDayNums = new Set(itineraryData.days.map((d) => d.dayNumber));
            for (const fbDay of fallback.days) {
                if (!existingDayNums.has(fbDay.dayNumber)) {
                    itineraryData.days.push(fbDay);
                }
            }
            itineraryData.days.sort((a, b) => a.dayNumber - b.dayNumber);
        }
        // Atomically claim the trip row in Neon HTTP (no multi-statement transaction support in neon-http)
        const claimed = await index_js_1.db
            .update(schema_js_1.trips)
            .set({ status: "saving", updatedAt: new Date() })
            .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_js_1.trips.id, tripId), (0, drizzle_orm_1.eq)(schema_js_1.trips.status, "generating")))
            .returning({ id: schema_js_1.trips.id });
        if (!claimed.length) {
            return; // Another worker already claimed or completed this trip
        }
        await index_js_1.db.delete(schema_js_1.itineraryDays).where((0, drizzle_orm_1.eq)(schema_js_1.itineraryDays.tripId, tripId));
        for (let dIdx = 0; dIdx < (itineraryData.days || []).length; dIdx++) {
            const day = itineraryData.days[dIdx];
            const dayNumber = day.dayNumber || dIdx + 1;
            const [insertedDay] = await index_js_1.db
                .insert(schema_js_1.itineraryDays)
                .values({
                tripId,
                dayNumber,
                themeTitle: day.themeTitle || `Day ${dIdx + 1} in ${destination}`,
            })
                .returning();
            const activityRows = (day.activities || []).map((act, idx) => {
                const coords = sanitizeActivityCoords(act.latitude, act.longitude, centerCoords, dayNumber, idx);
                return {
                    itineraryDayId: insertedDay.id,
                    timeSlot: act.timeSlot || "morning",
                    title: act.title,
                    description: act.description,
                    cost: act.cost || 0,
                    locationName: act.locationName,
                    latitude: coords.latitude,
                    longitude: coords.longitude,
                    orderIndex: idx,
                };
            });
            if (activityRows.length > 0) {
                await index_js_1.db.insert(schema_js_1.activities).values(activityRows);
            }
        }
        await index_js_1.db
            .update(schema_js_1.trips)
            .set({
            totalEstimatedCost: itineraryData.totalEstimatedCost || 0,
            coverImageUrl,
            status: "completed",
            updatedAt: new Date(),
        })
            .where((0, drizzle_orm_1.eq)(schema_js_1.trips.id, tripId));
        console.log(`✅ Trip ${tripId} generated and saved to Neon DB successfully.`);
    }
    catch (error) {
        console.error(`Failed to process trip ${tripId}:`, error);
        try {
            await index_js_1.db
                .update(schema_js_1.trips)
                .set({
                status: "failed",
                errorMessage: error?.message || "Generation failed",
                updatedAt: new Date(),
            })
                .where((0, drizzle_orm_1.eq)(schema_js_1.trips.id, tripId));
        }
        catch (statusErr) {
            console.error(`Failed to mark trip ${tripId} as failed:`, statusErr);
        }
    }
}
exports.tripGenerateFunction = client_js_1.inngest.createFunction({ id: "generate-trip-plan", name: "Generate Trip Plan" }, { event: "trip.generate" }, async ({ event, step }) => {
    await step.run("generate-and-persist-trip", async () => {
        await processTripGenerationDirect(event.data);
    });
    return { success: true, tripId: event.data.tripId };
});
exports.tripRefineFunction = client_js_1.inngest.createFunction({ id: "refine-trip-plan", name: "Refine Trip Plan" }, { event: "trip.refine" }, async ({ event, step }) => {
    const { tripId, refinementPrompt } = event.data;
    await step.run("apply-refinement", async () => {
        console.log(`Refining trip ${tripId} with user prompt: "${refinementPrompt}"`);
        // For refinement, update trip notes or mark updated timestamp
        await index_js_1.db
            .update(schema_js_1.trips)
            .set({
            updatedAt: new Date(),
        })
            .where((0, drizzle_orm_1.eq)(schema_js_1.trips.id, tripId));
    });
    return { success: true, tripId };
});
// Consumes `clerk/user.created` and inserts/upserts the user into Neon.
exports.syncUserCreated = client_js_1.inngest.createFunction({ id: "sync-user-created", name: "Sync Created Clerk User to Neon DB" }, { event: "clerk/user.created" }, async ({ event, step }) => {
    const { clerkId, email, name, avatarUrl } = event.data;
    const result = await step.run("insert-user", async () => {
        console.log(`📥 [Inngest] Creating Clerk user ${clerkId} (${email}) in Neon DB...`);
        const [upserted] = await index_js_1.db
            .insert(schema_js_1.users)
            .values({
            clerkId,
            email: email || null,
            name: name || null,
            avatarUrl: avatarUrl || null,
            updatedAt: new Date(),
        })
            .onConflictDoUpdate({
            target: schema_js_1.users.clerkId,
            set: {
                email: email || null,
                name: name || null,
                avatarUrl: avatarUrl || null,
                updatedAt: new Date(),
            },
        })
            .returning();
        console.log(`✅ [Inngest] Successfully inserted user ${clerkId} into Neon (ID: ${upserted?.id})`);
        return upserted;
    });
    return { success: true, user: result };
});
// Consumes `clerk/user.updated` and upserts the latest user fields into Neon.
exports.syncUserUpdated = client_js_1.inngest.createFunction({ id: "sync-user-updated", name: "Sync Updated Clerk User to Neon DB" }, { event: "clerk/user.updated" }, async ({ event, step }) => {
    const { clerkId, email, name, avatarUrl } = event.data;
    const result = await step.run("upsert-user", async () => {
        console.log(`🔄 [Inngest] Updating Clerk user ${clerkId} (${email}) in Neon DB...`);
        const [upserted] = await index_js_1.db
            .insert(schema_js_1.users)
            .values({
            clerkId,
            email: email || null,
            name: name || null,
            avatarUrl: avatarUrl || null,
            updatedAt: new Date(),
        })
            .onConflictDoUpdate({
            target: schema_js_1.users.clerkId,
            set: {
                email: email || null,
                name: name || null,
                avatarUrl: avatarUrl || null,
                updatedAt: new Date(),
            },
        })
            .returning();
        console.log(`✅ [Inngest] Successfully updated user ${clerkId} in Neon (ID: ${upserted?.id})`);
        return upserted;
    });
    return { success: true, user: result };
});
// Consumes `clerk/user.deleted` and removes the user from Neon.
exports.syncUserDeleted = client_js_1.inngest.createFunction({ id: "sync-user-deleted", name: "Delete Clerk User from Neon DB" }, { event: "clerk/user.deleted" }, async ({ event, step }) => {
    const { clerkId } = event.data;
    await step.run("delete-user", async () => {
        console.log(`🗑️ [Inngest] Deleting Clerk user ${clerkId} from Neon DB...`);
        await index_js_1.db.delete(schema_js_1.users).where((0, drizzle_orm_1.eq)(schema_js_1.users.clerkId, clerkId));
        console.log(`✅ [Inngest] Successfully deleted user ${clerkId} from Neon`);
    });
    return { success: true, clerkId };
});
// Backward compatibility alias
exports.syncUserFunction = exports.syncUserCreated;
