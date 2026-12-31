import { Platform } from "react-native";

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

export interface FullTripDetails extends TripSummary {
  days: ItineraryDayItem[];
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
  try {
    const url = clerkId
      ? `${API_BASE_URL}/api/trips?clerkId=${encodeURIComponent(clerkId)}`
      : `${API_BASE_URL}/api/trips`;

    const res = await fetch(url);
    if (!res.ok) throw new Error("Failed to fetch trips");
    const data = await res.json();

    if (data.trips && data.trips.length > 0) {
      return data.trips;
    }
    return DEMO_TRIPS;
  } catch (err) {
    console.warn("Could not fetch remote trips, using demo trips:", err);
    return DEMO_TRIPS;
  }
}

export async function getTripById(tripId: string): Promise<FullTripDetails | null> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/trips/${tripId}`);
    if (!res.ok) throw new Error("Failed to fetch trip details");
    const data = await res.json();
    return data.trip;
  } catch (err) {
    console.warn("Could not fetch remote trip details, using demo fallback:", err);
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
}

export async function deleteTrip(tripId: string): Promise<boolean> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/trips/${encodeURIComponent(tripId)}`, {
      method: "DELETE",
    });
    if (!res.ok) return false;
    const data = await res.json();
    return Boolean(data.success);
  } catch (err) {
    console.warn("Failed to delete trip:", err);
    return false;
  }
}

export async function updateTripCover(
  tripId: string,
  imageBase64: string,
  mimeType = "image/jpeg"
): Promise<string | null> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/trips/${encodeURIComponent(tripId)}/cover`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ imageBase64, mimeType }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data.coverImageUrl || null;
  } catch (err) {
    console.warn("Failed to update trip cover:", err);
    return null;
  }
}

export async function resetTripCover(tripId: string): Promise<string | null> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/trips/${encodeURIComponent(tripId)}/cover`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reset: true }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data.coverImageUrl || null;
  } catch (err) {
    console.warn("Failed to reset trip cover:", err);
    return null;
  }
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

export async function sendAssistantMessage(message: string): Promise<string> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/assistant/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message }),
    });
    if (!res.ok) throw new Error("Assistant request failed");
    const data = await res.json();
    return data.reply;
  } catch (err) {
    console.warn("Using offline assistant reply:", err);
    return `That sounds like an amazing journey! In our Trip Planner tab, you can enter your destination and get a complete day-by-day itinerary tailored to your interests and budget!`;
  }
}
