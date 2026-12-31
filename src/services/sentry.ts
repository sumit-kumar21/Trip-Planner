import * as Sentry from "@sentry/react-native";

const SENTRY_DSN =
  "https://e49e510688725c756c01d090d6dc54db@o4512406616932352.ingest.us.sentry.io/4512406625648640";

let isInitialized = false;

export const navigationIntegration = Sentry.reactNavigationIntegration({
  enableTimeToInitialDisplay: true,
});

export const logger = Sentry.logger;
export const startSpan = Sentry.startSpan;
export { Sentry };

export const SentryTracker = {
  init: () => {
    if (isInitialized) return;
    isInitialized = true;

    Sentry.init({
      dsn: SENTRY_DSN,
      environment: __DEV__ ? "development" : "production",

      // Tracing & Distributed Trace Propagation
      tracesSampler: (samplingContext) => {
        if (samplingContext.parentSampled !== undefined) {
          return samplingContext.parentSampled;
        }
        if (__DEV__) {
          return 1.0;
        }
        const name = samplingContext.name || "";
        if (name.includes("/status") || name.includes("/health")) {
          return 0.05;
        }
        return 0.2;
      },
      tracePropagationTargets: [
        "localhost",
        "10.0.2.2",
        /^https?:\/\/localhost:3000/,
        /^http:\/\/10\.0\.2\.2:3000/,
      ],

      // Session Replay
      replaysSessionSampleRate: __DEV__ ? 0.1 : 0.05,
      replaysOnErrorSampleRate: __DEV__ ? 1.0 : 0.5,

      integrations: [
        navigationIntegration,
        Sentry.mobileReplayIntegration(),
      ],

      beforeBreadcrumb: (breadcrumb) => {
        const scrubSessionIds = (value: string) =>
          value
            .replace(/created_session_id=[^&\s]+/gi, "created_session_id=[REDACTED]")
            .replace(/sess_[A-Za-z0-9_-]+/g, "sess_[REDACTED]");

        if (typeof breadcrumb.message === "string") {
          breadcrumb.message = scrubSessionIds(breadcrumb.message);
        }
        if (breadcrumb.data && typeof breadcrumb.data === "object") {
          const sanitizedData: Record<string, unknown> = { ...breadcrumb.data };
          for (const [k, v] of Object.entries(sanitizedData)) {
            if (typeof v === "string") {
              sanitizedData[k] = scrubSessionIds(v);
            }
          }
          breadcrumb.data = sanitizedData;
        }
        return breadcrumb;
      },

      // Structured Logs
      enableLogs: true,
      logsOrigin: "js",
      beforeSendLog: (log) => {
        if (!__DEV__ && log.level === "trace") {
          return null;
        }
        return log;
      },
    });

    Sentry.logger.info("Sentry SDK initialized", {
      environment: __DEV__ ? "development" : "production",
      logs_origin: "js",
      tracing_enabled: true,
      replay_enabled: true,
    });
  },

  captureException: (error: unknown, context?: Record<string, unknown>) => {
    Sentry.withScope((scope) => {
      if (context) {
        scope.setContext("extra", context);
      }
      Sentry.captureException(error);
    });
  },

  captureMessage: (message: string, level: "info" | "warning" | "error" = "info") => {
    Sentry.captureMessage(message, level);
  },

  setUser: (user: { id?: string; email?: string; name?: string } | null) => {
    if (user) {
      Sentry.setUser({
        id: user.id,
        email: user.email,
        username: user.name,
      });
      if (user.id) {
        Sentry.getGlobalScope().setAttributes({ user_id: user.id });
      }
    } else {
      Sentry.setUser(null);
      Sentry.getGlobalScope().setAttributes({ user_id: "anonymous" });
    }
  },
};
