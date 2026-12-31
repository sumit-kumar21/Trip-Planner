import * as dotenv from "dotenv";
import * as Sentry from "@sentry/node";

dotenv.config();

if (process.env.SENTRY_DSN) {
  const isProd = process.env.NODE_ENV === "production";
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    environment: process.env.NODE_ENV || "development",
    tracesSampler: (samplingContext) => {
      if (samplingContext.parentSampled !== undefined) {
        return samplingContext.parentSampled;
      }
      const name = samplingContext.name || "";
      if (name.includes("/api/inngest") && name.startsWith("PUT")) {
        return 0;
      }
      if (!isProd) {
        return 1.0;
      }
      if (name.includes("/status") || name.includes("/health")) {
        return 0.05;
      }
      return 0.2;
    },
  });
  console.log("🛡️ Sentry initialized for Backend API (Tracing enabled)");
}
