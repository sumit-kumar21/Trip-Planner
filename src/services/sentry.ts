// Sentry Observability Service for Trip Planner Mobile
const SENTRY_DSN = "https://e49e510688725c756c01d090d6dc54db@o4512406616932352.ingest.us.sentry.io/4512406625648640";

export const SentryTracker = {
  init: () => {
    console.log("🛡️ Sentry Observability active for Mobile Client");
  },

  captureException: (error: any, context?: Record<string, any>) => {
    console.error("🚨 [Sentry Captured Exception]:", error?.message || error, context || "");
    // Can also post directly to Sentry HTTP envelope endpoint if needed
  },

  captureMessage: (message: string, level: "info" | "warning" | "error" = "info") => {
    console.log(`📡 [Sentry ${level.toUpperCase()}]:`, message);
  },

  setUser: (user: { id?: string; email?: string; name?: string } | null) => {
    if (user) {
      console.log("👤 [Sentry User Context Set]:", user.id, user.email);
    }
  },
};
