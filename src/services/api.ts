import { Platform } from "react-native";
import { logger, SentryTracker, startSpan } from "./sentry";

export const API_BASE_URL = Platform.OS === "android" ? "http://10.0.2.2:3000" : "http://localhost:3000";

export interface TripSummary {
  id: string;
  destination: string;
  startDate?: string;
  endDate?: string;
  durationDays: number;
  travelersCount: number;
  budgetLevel: string;
  travelPace: string;
  interests?: string[];
  totalEstimatedCost: number;
  budgetBreakdown?: BudgetBreakdown | null;
  coverImageUrl?: string;
  status: "generating" | "completed" | "failed";
  createdAt: string;
}

export interface ActivityItem {
  id: string;
  timeSlot: "morning" | "afternoon" | "evening";
  title: string;
  description?: string;
  cost: number;
  locationName?: string;
  latitude?: string;
  longitude?: string;
  orderIndex: number;
}

export interface ItineraryDayItem {
  id: string;
  dayNumber: number;
  themeTitle: string;
  date?: string;
  activities: ActivityItem[];
}

export interface BudgetBreakdownItem {
  category: string;
  description: string;
  amount: number;
}

export interface BudgetBreakdown {
  totalPerPerson: number;
  items: BudgetBreakdownItem[];
}

export interface AccommodationRecommendation {
  name: string;
  pricePerNight: number;
  description: string;
}

export interface FullTripDetails extends TripSummary {
  days: ItineraryDayItem[];
  budgetBreakdown?: BudgetBreakdown | null;
  accommodations?: AccommodationRecommendation[] | null;
}

// Fallback demo trips if backend is starting up or empty
export const DEMO_TRIPS: TripSummary[] = [
  {
    id: "demo-bali",
    destination: "Bali, Indonesia",
    durationDays: 3,
    travelersCount: 1,
    budgetLevel: "Comfort",
    travelPace: "Balanced",
    totalEstimatedCost: 152,
    coverImageUrl: "https://images.unsplash.com/photo-1537996194471-e657df975ab4?auto=format&fit=crop&w=800&q=80",
    status: "completed",
    createdAt: new Date().toISOString(),
  },
  {
    id: "demo-istanbul",
    destination: "Istanbul, Turkey",
    durationDays: 5,
    travelersCount: 2,
    budgetLevel: "Comfort",
    travelPace: "Balanced",
    totalEstimatedCost: 310,
    coverImageUrl: "https://images.unsplash.com/photo-1541432901042-2d8bd64b4a1b?auto=format&fit=crop&w=800&q=80",
    status: "completed",
    createdAt: new Date().toISOString(),
  },
  {
    id: "demo-tokyo",
    destination: "Tokyo, Japan",
    durationDays: 5,
    travelersCount: 1,
    budgetLevel: "Luxury",
    travelPace: "Fast-paced",
    totalEstimatedCost: 550,
    coverImageUrl: "https://images.unsplash.com/photo-1503899036084-c55cdd92da26?auto=format&fit=crop&w=800&q=80",
    status: "completed",
    createdAt: new Date().toISOString(),
  },
];

export async function getTrips(clerkId?: string): Promise<TripSummary[]> {
  return startSpan({ op: "http.client", name: "GET /api/trips" }, async (span) => {
    const startTime = Date.now();
    try {
      const url = clerkId
        ? `${API_BASE_URL}/api/trips?clerkId=${encodeURIComponent(clerkId)}`
        : `${API_BASE_URL}/api/trips`;

      const res = await fetch(url);
      span.setAttribute("http.response.status_code", res.status);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();

      if (data.trips && data.trips.length > 0) {
        span.setAttribute("trips.source", "api");
        span.setAttribute("trips.count", data.trips.length);
        logger.info("Fetched trips feed", {
          endpoint: "/api/trips",
          source: "api",
          trip_count: data.trips.length,
          duration_ms: Date.now() - startTime,
        });
        return data.trips;
      }

      span.setAttribute("trips.source", "demo_fallback");
      span.setAttribute("trips.count", DEMO_TRIPS.length);
      logger.info("Trips feed empty, returning demo trips", {
        endpoint: "/api/trips",
        source: "demo_fallback",
        trip_count: DEMO_TRIPS.length,
        duration_ms: Date.now() - startTime,
      });
      return DEMO_TRIPS;
    } catch (err: any) {
      span.setAttribute("trips.source", "demo_fallback");
      logger.warn("Failed to fetch trips, using demo fallback", {
        endpoint: "/api/trips",
        source: "demo_fallback",
        error_message: err?.message || "Network error",
        duration_ms: Date.now() - startTime,
      });
      return DEMO_TRIPS;
    }
  });
}

export async function getTripById(tripId: string): Promise<FullTripDetails | null> {
  return startSpan({ op: "http.client", name: "GET /api/trips/:id" }, async (span) => {
    span.setAttribute("trip.id", tripId);
    const startTime = Date.now();
    try {
      const res = await fetch(`${API_BASE_URL}/api/trips/${tripId}`);
      span.setAttribute("http.response.status_code", res.status);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      span.setAttribute("trip.status", data.trip?.status || "unknown");
      span.setAttribute("trip.day_count", data.trip?.days?.length ?? 0);
      logger.info("Fetched trip details", {
        endpoint: "/api/trips/:id",
        trip_id: tripId,
        trip_status: data.trip?.status || "unknown",
        day_count: data.trip?.days?.length ?? 0,
        duration_ms: Date.now() - startTime,
      });
      return data.trip;
    } catch (err: any) {
      logger.error("Failed to fetch trip details, using demo fallback", {
        endpoint: "/api/trips/:id",
        trip_id: tripId,
        error_message: err?.message || "Network error",
        duration_ms: Date.now() - startTime,
      });
      SentryTracker.captureException(err, { endpoint: "/api/trips/:id", trip_id: tripId });
      // Return sample Bali details
      return {
      id: tripId,
      destination: "Bali, Indonesia",
      durationDays: 3,
      travelersCount: 1,
      budgetLevel: "Comfort",
      travelPace: "Balanced",
      totalEstimatedCost: 152,
      coverImageUrl: "https://images.unsplash.com/photo-1537996194471-e657df975ab4?auto=format&fit=crop&w=1200&q=80",
      status: "completed",
      createdAt: new Date().toISOString(),
      days: [
        {
          id: "day-1",
          dayNumber: 1,
          themeTitle: "Cultural Exploration in Ubud",
          activities: [
            {
              id: "act-1",
              timeSlot: "morning",
              title: "Visit the Sacred Monkey Forest Sanctuary",
              description: "Wander through the lush Monkey Forest, home to hundreds of playful macaques and ancient temples.",
              cost: 10,
              locationName: "Ubud Monkey Forest",
              latitude: "-8.5194",
              longitude: "115.2632",
              orderIndex: 0,
            },
            {
              id: "act-2",
              timeSlot: "afternoon",
              title: "Lunch at Warung Babi Guling Ibu Oka",
              description: "Enjoy a traditional Balinese meal featuring the famous Babi Guling (roast pig) in a serene local eatery.",
              cost: 15,
              locationName: "Ibu Oka, Ubud",
              latitude: "-8.5069",
              longitude: "115.2625",
              orderIndex: 1,
            },
            {
              id: "act-3",
              timeSlot: "evening",
              title: "Explore Ubud Art Market",
              description: "Stroll through the vibrant Ubud Art Market, where you can find handcrafted souvenirs and local art.",
              cost: 25,
              locationName: "Ubud Art Market",
              latitude: "-8.5069",
              longitude: "115.2625",
              orderIndex: 2,
            },
          ],
        },
        {
          id: "day-2",
          dayNumber: 2,
          themeTitle: "Adventure in the Rice Terraces",
          activities: [
            {
              id: "act-4",
              timeSlot: "morning",
              title: "Tegallalang Rice Terrace Trek",
              description: "Walk the scenic emerald terraced hillsides and experience traditional Subak irrigation systems.",
              cost: 15,
              locationName: "Tegallalang",
              latitude: "-8.4333",
              longitude: "115.2833",
              orderIndex: 0,
            },
            {
              id: "act-5",
              timeSlot: "afternoon",
              title: "Tirta Empul Water Temple Blessing",
              description: "Experience the sacred holy spring water pools and spiritual Balinese heritage.",
              cost: 20,
              locationName: "Tirta Empul",
              latitude: "-8.4149",
              longitude: "115.3155",
              orderIndex: 1,
            },
            {
              id: "act-6",
              timeSlot: "evening",
              title: "Boutique Cafe Dinner & Live Gamelan",
              description: "Taste farm-to-table organic treats while enjoying traditional music.",
              cost: 30,
              locationName: "Downtown Ubud",
              latitude: "-8.5075",
              longitude: "115.2640",
              orderIndex: 2,
            },
          ],
        },
      ],
    };
    }
  });
}

export async function deleteTrip(tripId: string): Promise<boolean> {
  return startSpan({ op: "http.client", name: "DELETE /api/trips/:id" }, async (span) => {
    span.setAttribute("trip.id", tripId);
    const startTime = Date.now();
    try {
      const res = await fetch(`${API_BASE_URL}/api/trips/${encodeURIComponent(tripId)}`, {
        method: "DELETE",
      });
      span.setAttribute("http.response.status_code", res.status);
      if (!res.ok) {
        logger.error("Trip deletion rejected by API", {
          endpoint: "/api/trips/:id",
          method: "DELETE",
          trip_id: tripId,
          status_code: res.status,
          duration_ms: Date.now() - startTime,
        });
        return false;
      }
      const data = await res.json();
      const success = Boolean(data.success);
      span.setAttribute("trip.deleted", success);
      logger.info("Trip deleted", {
        endpoint: "/api/trips/:id",
        method: "DELETE",
        trip_id: tripId,
        success,
        duration_ms: Date.now() - startTime,
      });
      return success;
    } catch (err: any) {
      logger.error("Failed to delete trip", {
        endpoint: "/api/trips/:id",
        method: "DELETE",
        trip_id: tripId,
        error_message: err?.message || "Network error",
        duration_ms: Date.now() - startTime,
      });
      SentryTracker.captureException(err, { endpoint: "DELETE /api/trips/:id", trip_id: tripId });
      return false;
    }
  });
}

export async function updateTripCover(
  tripId: string,
  imageBase64: string,
  mimeType = "image/jpeg"
): Promise<string | null> {
  return startSpan({ op: "http.client", name: "PATCH /api/trips/:id/cover" }, async (span) => {
    span.setAttribute("trip.id", tripId);
    span.setAttribute("cover.action", "upload");
    const startTime = Date.now();
    try {
      const res = await fetch(`${API_BASE_URL}/api/trips/${encodeURIComponent(tripId)}/cover`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageBase64, mimeType }),
      });
      span.setAttribute("http.response.status_code", res.status);
      if (!res.ok) {
        logger.error("Trip cover upload failed", {
          endpoint: "/api/trips/:id/cover",
          trip_id: tripId,
          action: "upload",
          status_code: res.status,
          duration_ms: Date.now() - startTime,
        });
        return null;
      }
      const data = await res.json();
      logger.info("Trip cover updated", {
        endpoint: "/api/trips/:id/cover",
        trip_id: tripId,
        action: "upload",
        mime_type: mimeType,
        duration_ms: Date.now() - startTime,
      });
      return data.coverImageUrl || null;
    } catch (err: any) {
      logger.error("Failed to update trip cover", {
        endpoint: "/api/trips/:id/cover",
        trip_id: tripId,
        action: "upload",
        error_message: err?.message || "Network error",
        duration_ms: Date.now() - startTime,
      });
      SentryTracker.captureException(err, { endpoint: "PATCH /api/trips/:id/cover", trip_id: tripId });
      return null;
    }
  });
}

export async function resetTripCover(tripId: string): Promise<string | null> {
  return startSpan({ op: "http.client", name: "PATCH /api/trips/:id/cover" }, async (span) => {
    span.setAttribute("trip.id", tripId);
    span.setAttribute("cover.action", "reset");
    const startTime = Date.now();
    try {
      const res = await fetch(`${API_BASE_URL}/api/trips/${encodeURIComponent(tripId)}/cover`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reset: true }),
      });
      span.setAttribute("http.response.status_code", res.status);
      if (!res.ok) {
        logger.error("Trip cover reset failed", {
          endpoint: "/api/trips/:id/cover",
          trip_id: tripId,
          action: "reset",
          status_code: res.status,
          duration_ms: Date.now() - startTime,
        });
        return null;
      }
      const data = await res.json();
      logger.info("Trip cover reset", {
        endpoint: "/api/trips/:id/cover",
        trip_id: tripId,
        action: "reset",
        duration_ms: Date.now() - startTime,
      });
      return data.coverImageUrl || null;
    } catch (err: any) {
      logger.error("Failed to reset trip cover", {
        endpoint: "/api/trips/:id/cover",
        trip_id: tripId,
        action: "reset",
        error_message: err?.message || "Network error",
        duration_ms: Date.now() - startTime,
      });
      SentryTracker.captureException(err, { endpoint: "PATCH /api/trips/:id/cover", trip_id: tripId });
      return null;
    }
  });
}

export interface UserStats {
  totalTrips: number;
  totalDays: number;
  countriesVisited: number;
}

export async function getUserStats(clerkId: string): Promise<UserStats> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/users/${encodeURIComponent(clerkId)}`);
    if (!res.ok) throw new Error("Failed to fetch user stats");
    const data = await res.json();
    return data.stats;
  } catch (err) {
    console.warn("Could not fetch remote user stats, using defaults:", err);
    return {
      totalTrips: 1,
      totalDays: 3,
      countriesVisited: 1,
    };
  }
}

export async function sendAssistantMessage(message: string, sessionId?: string): Promise<string> {
  return startSpan({ op: "http.client", name: "POST /api/assistant/chat" }, async (span) => {
    span.setAttribute("assistant.prompt_length", message.length);
    const startTime = Date.now();
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (sessionId) {
        headers.Authorization = `Bearer ${sessionId}`;
      }
      const res = await fetch(`${API_BASE_URL}/api/assistant/chat`, {
        method: "POST",
        headers,
        body: JSON.stringify({ message }),
      });
      span.setAttribute("http.response.status_code", res.status);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      span.setAttribute("assistant.reply_length", data.reply?.length ?? 0);
      logger.info("Assistant reply received", {
        endpoint: "/api/assistant/chat",
        prompt_length: message.length,
        reply_length: data.reply?.length ?? 0,
        duration_ms: Date.now() - startTime,
      });
      return data.reply;
    } catch (err: any) {
      logger.warn("Assistant API unavailable, using offline reply", {
        endpoint: "/api/assistant/chat",
        prompt_length: message.length,
        error_message: err?.message || "Network error",
        duration_ms: Date.now() - startTime,
      });
      return `That sounds like an amazing journey! In our Trip Planner tab, you can enter your destination and get a complete day-by-day itinerary tailored to your interests and budget!`;
    }
  });
}

const OFFLINE_ASSISTANT_FALLBACK =
  "That sounds like an amazing journey! In our Trip Planner tab, you can enter your destination and get a complete day-by-day itinerary tailored to your interests and budget!";

export interface AssistantMessageItem {
  id?: string;
  sender: "ai" | "user";
  text: string;
  createdAt?: string;
}

export async function getAssistantMessages(sessionId: string): Promise<AssistantMessageItem[]> {
  if (!sessionId) return [];
  return startSpan({ op: "http.client", name: "GET /api/assistant/messages" }, async (span) => {
    const startTime = Date.now();
    try {
      const res = await fetch(`${API_BASE_URL}/api/assistant/messages`, {
        headers: { Authorization: `Bearer ${sessionId}` },
      });
      span.setAttribute("http.response.status_code", res.status);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const list = Array.isArray(data.messages) ? data.messages : [];
      span.setAttribute("assistant.message_count", list.length);
      logger.info("Loaded assistant chat history", {
        endpoint: "/api/assistant/messages",
        message_count: list.length,
        duration_ms: Date.now() - startTime,
      });
      return list;
    } catch (err: any) {
      logger.warn("Failed to load assistant chat history", {
        endpoint: "/api/assistant/messages",
        error_message: err?.message || "Network error",
        duration_ms: Date.now() - startTime,
      });
      return [];
    }
  });
}

export async function deleteAssistantMessages(sessionId: string): Promise<boolean> {
  if (!sessionId) return false;
  return startSpan({ op: "http.client", name: "DELETE /api/assistant/messages" }, async (span) => {
    const startTime = Date.now();
    try {
      const res = await fetch(`${API_BASE_URL}/api/assistant/messages`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${sessionId}` },
      });
      span.setAttribute("http.response.status_code", res.status);
      if (!res.ok) {
        logger.error("Failed to delete assistant messages", {
          endpoint: "/api/assistant/messages",
          method: "DELETE",
          status_code: res.status,
          duration_ms: Date.now() - startTime,
        });
        return false;
      }
      const data = await res.json();
      logger.info("Deleted assistant chat history", {
        endpoint: "/api/assistant/messages",
        method: "DELETE",
        deleted_count: data.deletedCount ?? 0,
        duration_ms: Date.now() - startTime,
      });
      return Boolean(data.success);
    } catch (err: any) {
      logger.error("Error deleting assistant messages", {
        endpoint: "/api/assistant/messages",
        method: "DELETE",
        error_message: err?.message || "Network error",
        duration_ms: Date.now() - startTime,
      });
      SentryTracker.captureException(err, { endpoint: "DELETE /api/assistant/messages" });
      return false;
    }
  });
}

export function streamAssistantMessage(
  message: string,
  callbacks: {
    onChunk: (chunk: string) => void;
    onComplete: (fullText: string) => void;
    onError?: (error: Error) => void;
  },
  sessionId?: string
): () => void {
  let cancelActiveRequest = () => {};

  startSpan(
    {
      op: "http.client",
      name: "POST /api/assistant/chat/stream",
    },
    (span) =>
      new Promise<void>((resolve) => {
        span.setAttribute("assistant.prompt_length", message.length);
        const startTime = Date.now();
        const xhr = new XMLHttpRequest();
        let lastIndex = 0;
        let sseBuffer = "";
        let accumulatedText = "";
        let finished = false;

        const processDelta = (rawDelta: string) => {
          if (!rawDelta) return;
          sseBuffer += rawDelta;
          const lines = sseBuffer.split("\n");
          sseBuffer = lines.pop() ?? "";

          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed.startsWith("data:")) continue;
            const jsonStr = trimmed.slice(5).trim();
            if (!jsonStr) continue;

            try {
              const parsed = JSON.parse(jsonStr) as { chunk?: string; done?: boolean };
              if (parsed.chunk) {
                accumulatedText += parsed.chunk;
                callbacks.onChunk(parsed.chunk);
              }
            } catch {
              // Ignore malformed partial SSE frames
            }
          }
        };

        const finishWithFallback = (reason: string) => {
          if (finished) return;
          finished = true;
          logger.warn("Assistant stream unavailable, using offline reply", {
            endpoint: "/api/assistant/chat/stream",
            prompt_length: message.length,
            error_message: reason,
            duration_ms: Date.now() - startTime,
          });
          if (!accumulatedText) {
            accumulatedText = OFFLINE_ASSISTANT_FALLBACK;
            callbacks.onChunk(OFFLINE_ASSISTANT_FALLBACK);
          }
          callbacks.onComplete(accumulatedText);
          resolve();
        };

        xhr.open("POST", `${API_BASE_URL}/api/assistant/chat/stream`);
        xhr.setRequestHeader("Content-Type", "application/json");
        xhr.setRequestHeader("Accept", "text/event-stream");
        if (sessionId) {
          xhr.setRequestHeader("Authorization", `Bearer ${sessionId}`);
        }
        xhr.timeout = 45000;

        const flushIncrementalResponse = () => {
          const responseText = xhr.responseText || "";
          if (responseText.length > lastIndex) {
            const delta = responseText.slice(lastIndex);
            lastIndex = responseText.length;
            processDelta(delta);
          }
        };

        xhr.onreadystatechange = () => {
          if (xhr.readyState === XMLHttpRequest.LOADING) {
            flushIncrementalResponse();
          }
        };

        xhr.onprogress = () => {
          flushIncrementalResponse();
        };

        xhr.onload = () => {
          span.setAttribute("http.response.status_code", xhr.status);
          flushIncrementalResponse();
          if (sseBuffer.trim()) {
            processDelta("\n");
          }

          if (xhr.status >= 200 && xhr.status < 300 && accumulatedText.length > 0) {
            if (finished) return;
            finished = true;
            span.setAttribute("assistant.reply_length", accumulatedText.length);
            logger.info("Assistant reply streamed", {
              endpoint: "/api/assistant/chat/stream",
              prompt_length: message.length,
              reply_length: accumulatedText.length,
              duration_ms: Date.now() - startTime,
            });
            callbacks.onComplete(accumulatedText);
            resolve();
          } else {
            finishWithFallback(`HTTP ${xhr.status}`);
          }
        };

        xhr.onerror = () => {
          const err = new Error("Network error while streaming assistant response");
          callbacks.onError?.(err);
          finishWithFallback(err.message);
        };

        xhr.ontimeout = () => {
          const err = new Error("Assistant stream timed out");
          callbacks.onError?.(err);
          finishWithFallback(err.message);
        };

        cancelActiveRequest = () => {
          if (!finished) {
            finished = true;
            xhr.abort();
            resolve();
          }
        };

        xhr.send(JSON.stringify({ message }));
      })
  ).catch(() => {});

  return () => cancelActiveRequest();
}
