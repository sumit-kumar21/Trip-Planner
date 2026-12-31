import { Router } from "express";
import { db } from "../db/index.js";
import { trips, users } from "../db/schema.js";
import { eq, desc } from "drizzle-orm";
import { inngest } from "../inngest/client.js";
import { ensureTripBudgetAndStays, processTripGenerationDirect } from "../inngest/functions.js";
import {
  deleteImageFromImageKitByUrl,
  getDestinationCover,
  uploadTripCoverToImageKit,
} from "../lib/imagekit.js";

export const tripsRouter = Router();

async function ensureTripCoverImage<T extends { id: string; destination: string; coverImageUrl: string | null }>(
  trip: T
): Promise<T> {
  const needsRefresh =
    !trip.coverImageUrl ||
    trip.coverImageUrl.includes("ik.imagekit.io/kecd9eczf/tr:");

  if (!needsRefresh) return trip;

  const freshUrl = await getDestinationCover(trip.destination);
  if (freshUrl && freshUrl !== trip.coverImageUrl) {
    await db
      .update(trips)
      .set({ coverImageUrl: freshUrl })
      .where(eq(trips.id, trip.id));
    return { ...trip, coverImageUrl: freshUrl };
  }

  return trip;
}

// 1. Generate a new Trip (Triggers Inngest background job)
tripsRouter.post("/generate", async (req, res) => {
  try {
    const {
      clerkId,
      destination,
      startDate,
      endDate,
      durationDays = 3,
      travelersCount = 1,
      budgetLevel = "Comfort",
      travelPace = "Balanced",
      interests = [],
    } = req.body;

    if (!destination) {
      return res.status(400).json({ error: "Destination is required" });
    }

    // Optional user lookup
    let userId: string | null = null;
    if (clerkId) {
      const user = await db.query.users.findFirst({
        where: eq(users.clerkId, clerkId),
      });
      if (user) userId = user.id;
    }

    // Insert pending trip record in Neon DB
    const [newTrip] = await db
      .insert(trips)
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
      await inngest.send({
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
    } catch (inngestErr) {
      console.warn("Inngest dispatch note:", inngestErr);
    }

    // Direct background worker execution ensures generation finishes even without inngest-cli
    processTripGenerationDirect({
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
  } catch (error: any) {
    console.error("Error creating trip:", error);
    return res.status(500).json({ error: "Failed to create trip", details: error.message });
  }
});

// 2. Poll trip status (for Mobile Loading Screen)
tripsRouter.get("/:id/status", async (req, res) => {
  try {
    const { id } = req.params;
    const trip = await db.query.trips.findFirst({
      where: eq(trips.id, id),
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
  } catch (error: any) {
    return res.status(500).json({ error: "Failed to check status", details: error.message });
  }
});

// 3. Get full Trip Details with days & activities
tripsRouter.get("/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const trip = await db.query.trips.findFirst({
      where: eq(trips.id, id),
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
    const updatedTrip = await ensureTripBudgetAndStays(tripWithCover);
    return res.json({ trip: updatedTrip });
  } catch (error: any) {
    console.error("Error fetching trip:", error);
    return res.status(500).json({ error: "Failed to fetch trip", details: error.message });
  }
});

// 4. List trips for a user (or all trips for demo feed)
tripsRouter.get("/", async (req, res) => {
  try {
    const { clerkId } = req.query;

    const query = clerkId
      ? db.query.trips.findMany({
          where: eq(trips.clerkId, String(clerkId)),
          orderBy: [desc(trips.createdAt)],
          limit: 20,
        })
      : db.query.trips.findMany({
          orderBy: [desc(trips.createdAt)],
          limit: 20,
        });

    const userTrips = await query;
    const updatedTrips = await Promise.all(
      userTrips.map(async (t) => {
        const withCover = await ensureTripCoverImage(t);
        const withBudget = await ensureTripBudgetAndStays(withCover);
        if (
          withBudget.budgetBreakdown?.totalPerPerson &&
          withBudget.totalEstimatedCost !== withBudget.budgetBreakdown.totalPerPerson
        ) {
          const syncedTotal = withBudget.budgetBreakdown.totalPerPerson;
          await db
            .update(trips)
            .set({ totalEstimatedCost: syncedTotal })
            .where(eq(trips.id, withBudget.id));
          return { ...withBudget, totalEstimatedCost: syncedTotal };
        }
        return withBudget;
      })
    );
    return res.json({ trips: updatedTrips });
  } catch (error: any) {
    return res.status(500).json({ error: "Failed to fetch trips", details: error.message });
  }
});

// 5. Refine an existing trip with AI
tripsRouter.post("/:id/refine", async (req, res) => {
  try {
    const { id } = req.params;
    const { refinementPrompt } = req.body;

    if (!refinementPrompt) {
      return res.status(400).json({ error: "refinementPrompt is required" });
    }

    await inngest.send({
      name: "trip.refine",
      data: {
        tripId: id,
        refinementPrompt,
      },
    });

    return res.json({ success: true, message: "Refinement started" });
  } catch (error: any) {
    return res.status(500).json({ error: "Failed to refine trip", details: error.message });
  }
});

// 6. Delete a trip by ID (cascades to itinerary_days & activities, and cleans up ImageKit cover)
tripsRouter.delete("/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const deleted = await db
      .delete(trips)
      .where(eq(trips.id, id))
      .returning({ id: trips.id, coverImageUrl: trips.coverImageUrl });

    if (!deleted.length) {
      return res.status(404).json({ error: "Trip not found" });
    }

    await deleteImageFromImageKitByUrl(deleted[0].coverImageUrl);

    return res.json({ success: true, deletedId: deleted[0].id });
  } catch (error: any) {
    console.error("Error deleting trip:", error);
    return res.status(500).json({ error: "Failed to delete trip", details: error.message });
  }
});

// 7. Update trip cover image (uploads to ImageKit or resets to default destination photo)
tripsRouter.patch("/:id/cover", async (req, res) => {
  try {
    const { id } = req.params;
    const { imageBase64, mimeType, reset } = req.body;

    const existing = await db.query.trips.findFirst({
      where: eq(trips.id, id),
      columns: { id: true, destination: true, coverImageUrl: true },
    });

    if (!existing) {
      return res.status(404).json({ error: "Trip not found" });
    }

    if (reset) {
      const defaultUrl = await getDestinationCover(existing.destination);
      await db
        .update(trips)
        .set({
          coverImageUrl: defaultUrl,
          updatedAt: new Date(),
        })
        .where(eq(trips.id, id));

      if (existing.coverImageUrl && existing.coverImageUrl !== defaultUrl) {
        await deleteImageFromImageKitByUrl(existing.coverImageUrl);
      }

      return res.json({ success: true, coverImageUrl: defaultUrl });
    }

    if (!imageBase64) {
      return res.status(400).json({ error: "imageBase64 is required" });
    }

    const ext = mimeType?.includes("png") ? "png" : "jpg";
    const fileName = `trip-${id}-${Date.now()}.${ext}`;
    const optimizedUrl = await uploadTripCoverToImageKit(
      imageBase64,
      fileName,
      mimeType || "image/jpeg"
    );

    await db
      .update(trips)
      .set({
        coverImageUrl: optimizedUrl,
        updatedAt: new Date(),
      })
      .where(eq(trips.id, id));

    if (existing.coverImageUrl && existing.coverImageUrl !== optimizedUrl) {
      await deleteImageFromImageKitByUrl(existing.coverImageUrl);
    }

    return res.json({ success: true, coverImageUrl: optimizedUrl });
  } catch (error: any) {
    console.error("Error updating trip cover:", error);
    return res.status(500).json({ error: "Failed to update cover image", details: error.message });
  }
});
