import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from "react";
import { Linking, Alert } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import InAppBrowser from "react-native-inappbrowser-reborn";
import { API_BASE_URL } from "./api";
import { SentryTracker, logger, startSpan } from "./sentry";
import {
  getClerkOAuthUrl,
  parseDeepLinkUrl,
  getCreatedSessionId,
  REDIRECT_URL,
} from "./clerkAuth";

export interface UserProfile {
  id?: string;
  clerkId: string;
  name: string;
  email: string;
  avatarUrl?: string;
  sessionId?: string;
}

interface AuthContextType {
  user: UserProfile | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  isInitialLoading: boolean;
  isAuthenticating: boolean;
  signInWithGoogle: () => Promise<void>;
  signInWithApple: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  isAuthenticated: false,
  isLoading: true,
  isInitialLoading: true,
  isAuthenticating: false,
  signInWithGoogle: async () => {},
  signInWithApple: async () => {},
  signOut: async () => {},
});

const USER_STORAGE_KEY = "@trip_planner_user";
const BACKEND_URL = API_BASE_URL;

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const isProcessingRef = useRef(false);
  const lastProcessedSessionRef = useRef<string | null>(null);

  // Sync profile to Neon Postgres backend
  const syncWithNeon = useCallback(async (profile: UserProfile): Promise<boolean> => {
    try {
      const res = await fetch(`${BACKEND_URL}/api/users/sync`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(profile),
      });
      return res.ok;
    } catch (err: any) {
      logger.warn("Neon user sync skipped", {
        user_id: profile.clerkId,
        error_message: err?.message || "Network error",
      });
      return false;
    }
  }, []);

  // Process incoming Clerk deep link callback
  const processCallbackUrl = useCallback(async (url: string) => {
    if (!url || !url.startsWith("tripplanner://")) return;
    if (isProcessingRef.current) return;
    isProcessingRef.current = true;
    const startTime = Date.now();

    try {
      await startSpan({ op: "auth.oauth", name: "Clerk OAuth Sign-In" }, async (span) => {
        setIsAuthenticating(true);
        const params = parseDeepLinkUrl(url);

        if (params.error || params.error_description) {
          throw new Error(params.error_description || params.error || "Authentication was cancelled");
        }

        const sessionId = getCreatedSessionId(params);
        if (!sessionId) {
          logger.warn("OAuth callback missing session id", { has_error: false });
          return;
        }

        if (lastProcessedSessionRef.current === sessionId) {
          return;
        }

        let sessionResponse: Response;
        try {
          sessionResponse = await fetch(`${BACKEND_URL}/api/auth/clerk-session`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ sessionId }),
          });
        } catch {
          throw new Error(
            `Cannot reach Trip Planner server (${BACKEND_URL}) to verify your sign-in. Please ensure the backend server is running.`
          );
        }

        span.setAttribute("http.response.status_code", sessionResponse.status);
        const sessionData = await sessionResponse.json().catch(() => null);
        if (!sessionResponse.ok || !sessionData?.user) {
          throw new Error(sessionData?.error || "Clerk session verification failed");
        }

        lastProcessedSessionRef.current = sessionId;

        const profile: UserProfile = {
          ...sessionData.user,
          sessionId,
        };

        await AsyncStorage.setItem(USER_STORAGE_KEY, JSON.stringify(profile));
        setUser(profile);
        SentryTracker.setUser({ id: profile.clerkId, email: profile.email, name: profile.name });
        const neonSynced = await syncWithNeon(profile);
        span.setAttribute("user.id", profile.clerkId);
        span.setAttribute("auth.neon_synced", neonSynced);

        logger.info("User signed in", {
          user_id: profile.clerkId,
          auth_provider: "clerk_oauth",
          neon_synced: neonSynced,
          duration_ms: Date.now() - startTime,
        });
      });
    } catch (err: any) {
      logger.error("OAuth callback failed", {
        auth_provider: "clerk_oauth",
        error_message: err?.message || "Unknown error",
        duration_ms: Date.now() - startTime,
      });
      SentryTracker.captureException(err, { flow: "processCallbackUrl" });
      Alert.alert("Sign-in failed", err?.message || "Could not complete sign in. Please try again.");
    } finally {
      setIsAuthenticating(false);
      isProcessingRef.current = false;
    }
  }, [syncWithNeon]);

  // Restore stored session & setup Deep Link listeners on launch
  useEffect(() => {
    const restoreSession = async () => {
      try {
        await startSpan({ op: "auth.session", name: "Restore Auth Session" }, async (span) => {
          const stored = await AsyncStorage.getItem(USER_STORAGE_KEY);
          if (stored) {
            const parsed = JSON.parse(stored) as UserProfile;
            if (!parsed.sessionId) {
              span.setAttribute("auth.restored", false);
              await AsyncStorage.removeItem(USER_STORAGE_KEY);
              return;
            }

            const sessionResponse = await fetch(`${BACKEND_URL}/api/auth/clerk-session`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ sessionId: parsed.sessionId }),
            });
            span.setAttribute("http.response.status_code", sessionResponse.status);
            const sessionData = await sessionResponse.json().catch(() => null);

            if (!sessionResponse.ok || !sessionData?.user) {
              span.setAttribute("auth.restored", false);
              logger.warn("Stored auth session expired or invalid", {
                status_code: sessionResponse.status,
              });
              await AsyncStorage.removeItem(USER_STORAGE_KEY);
              return;
            }

            const restoredProfile: UserProfile = {
              ...sessionData.user,
              sessionId: parsed.sessionId,
            };
            await AsyncStorage.setItem(USER_STORAGE_KEY, JSON.stringify(restoredProfile));
            setUser(restoredProfile);
            SentryTracker.setUser({
              id: restoredProfile.clerkId,
              email: restoredProfile.email,
              name: restoredProfile.name,
            });
            span.setAttribute("auth.restored", true);
            span.setAttribute("user.id", restoredProfile.clerkId);
            logger.info("Auth session restored", {
              user_id: restoredProfile.clerkId,
            });
          } else {
            span.setAttribute("auth.restored", false);
          }
        });
      } catch (err: any) {
        logger.warn("Failed to restore auth session", {
          error_message: err?.message || "Unknown error",
        });
      } finally {
        setIsInitialLoading(false);
      }
    };
    restoreSession();

    // 1. Listen for incoming deep links when app is running in background/foreground
    const subscription = Linking.addEventListener("url", ({ url }) => {
      console.log("🔗 Incoming deep link URL:", url?.split("?")[0]);
      if (url && url.startsWith("tripplanner://")) {
        processCallbackUrl(url);
      }
    });

    // 2. Check if app was cold-launched from an OAuth deep link
    Linking.getInitialURL().then((initialUrl) => {
      if (initialUrl && initialUrl.startsWith("tripplanner://")) {
        console.log("🔗 Cold-launched deep link URL:", initialUrl.split("?")[0]);
        processCallbackUrl(initialUrl);
      }
    });

    return () => {
      subscription.remove();
    };
  }, [processCallbackUrl]);

  const startOAuthFlow = async (strategy: "oauth_google" | "oauth_apple") => {
    setIsAuthenticating(true);
    try {
      const oauthUrl = await getClerkOAuthUrl(strategy);
      console.log(`[OAuth] Starting ${strategy} flow with URL:`, oauthUrl);

      if (await InAppBrowser.isAvailable()) {
        const authResult = await InAppBrowser.openAuth(oauthUrl, REDIRECT_URL, {
          // iOS
          ephemeralWebSession: false,
          // Android
          showTitle: false,
          enableUrlBarHiding: true,
          enableDefaultShare: false,
          forceCloseOnRedirection: false,
          showInRecents: true,
          hasBackButton: true,
        });

        console.log("[OAuth] InAppBrowser result:", authResult.type);
        if (authResult.type === "success" && authResult.url) {
          await processCallbackUrl(authResult.url);
        } else if (authResult.type === "cancel" || authResult.type === "dismiss") {
          logger.info("OAuth flow dismissed by user", {
            auth_provider: strategy,
            result_type: authResult.type,
          });
          setIsAuthenticating(false);
        }
      } else {
        await Linking.openURL(oauthUrl);
      }
    } catch (err: any) {
      logger.error("Failed to launch OAuth flow", {
        auth_provider: strategy,
        error_message: err?.message || "Unknown error",
      });
      SentryTracker.captureException(err, { flow: "startOAuthFlow", strategy });
      Alert.alert("Sign-in error", err?.message || "Could not launch sign-in. Please try again.");
      setIsAuthenticating(false);
    }
  };

  const signInWithGoogle = async () => {
    await startOAuthFlow("oauth_google");
  };

  const signInWithApple = async () => {
    await startOAuthFlow("oauth_apple");
  };

  const signOut = async () => {
    const signedOutUserId = user?.clerkId;
    try {
      await AsyncStorage.removeItem(USER_STORAGE_KEY);
      setUser(null);
      lastProcessedSessionRef.current = null;
      SentryTracker.setUser(null);
      logger.info("User signed out", {
        user_id: signedOutUserId || "unknown",
      });
      if (await InAppBrowser.isAvailable()) {
        InAppBrowser.closeAuth();
      }
    } catch (err: any) {
      logger.error("Error signing out", {
        user_id: signedOutUserId || "unknown",
        error_message: err?.message || "Unknown error",
      });
      SentryTracker.captureException(err, { flow: "signOut" });
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        isLoading: isInitialLoading || isAuthenticating,
        isInitialLoading,
        isAuthenticating,
        signInWithGoogle,
        signInWithApple,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
