import { Inngest } from "inngest";

// Initialize the Inngest client with app ID
export const inngest = new Inngest({
  id: "trip-planner-app",
  name: "AI Trip Planner",
  isDev: process.env.INNGEST_DEV === "1" || process.env.NODE_ENV !== "production",
});

// Event type definitions
export type TripGenerateEvent = {
  name: "trip.generate";
  data: {
    tripId: string;
    destination: string;
    startDate?: string;
    endDate?: string;
    durationDays: number;
    travelersCount: number;
    budgetLevel: string;
    travelPace: string;
    interests: string[];
  };
};

export type TripRefineEvent = {
  name: "trip.refine";
  data: {
    tripId: string;
    refinementPrompt: string;
  };
};

export type ClerkUserCreatedEvent = {
  name: "clerk/user.created";
  data: {
    clerkId: string;
    email?: string | null;
    name?: string | null;
    avatarUrl?: string | null;
    raw?: any;
  };
};

export type ClerkUserUpdatedEvent = {
  name: "clerk/user.updated";
  data: {
    clerkId: string;
    email?: string | null;
    name?: string | null;
    avatarUrl?: string | null;
    raw?: any;
  };
};

export type ClerkUserDeletedEvent = {
  name: "clerk/user.deleted";
  data: {
    clerkId: string;
    raw?: any;
  };
};

export type Events = {
  "trip.generate": TripGenerateEvent;
  "trip.refine": TripRefineEvent;
  "clerk/user.created": ClerkUserCreatedEvent;
  "clerk/user.updated": ClerkUserUpdatedEvent;
  "clerk/user.deleted": ClerkUserDeletedEvent;
};
