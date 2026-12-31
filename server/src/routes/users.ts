import { Router } from "express";
import { db } from "../db/index.js";
import { users } from "../db/schema.js";
import { eq } from "drizzle-orm";

export const usersRouter = Router();

// Sync user from Clerk to Neon Postgres
usersRouter.post("/sync", async (req, res) => {
  try {
    const { clerkId, email, name, avatarUrl } = req.body;

    if (!clerkId) {
      return res.status(400).json({ error: "clerkId is required" });
    }

    // Check if user already exists
    const existing = await db.select().from(users).where(eq(users.clerkId, clerkId));

    if (existing.length > 0) {
      const updated = await db
        .update(users)
        .set({
          email: email || existing[0].email,
          name: name || existing[0].name,
          avatarUrl: avatarUrl || existing[0].avatarUrl,
          updatedAt: new Date(),
        })
        .where(eq(users.clerkId, clerkId))
        .returning();

      return res.json({ success: true, user: updated[0] });
    }

    // Create new user
    const newUser = await db
      .insert(users)
      .values({
        clerkId,
        email,
        name,
        avatarUrl,
      })
      .returning();

    return res.status(201).json({ success: true, user: newUser[0] });
  } catch (error: any) {
    console.error("Error syncing user:", error);
    return res.status(500).json({ error: "Failed to sync user", details: error.message });
  }
});

// Get user profile & travel stats
usersRouter.get("/:clerkId", async (req, res) => {
  try {
    const { clerkId } = req.params;
    const user = await db.query.users.findFirst({
      where: eq(users.clerkId, clerkId),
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
  } catch (error: any) {
    return res.status(500).json({ error: "Failed to fetch user", details: error.message });
  }
});
