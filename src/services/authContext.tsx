import React, { createContext, useContext, useState, useEffect, useRef } from "react";
import { Linking, Alert } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import InAppBrowser from "react-native-inappbrowser-reborn";
import { API_BASE_URL } from "./api";
import { SentryTracker } from "./sentry";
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
  const syncWithNeon = async (profile: UserProfile) => {
    try {
      await fetch(`${BACKEND_URL}/api/users/sync`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(profile),
      });
    } catch (err) {
      console.warn("Neon sync note (backend unreachable or offline):", err);
    }
  };

  // Process incoming Clerk deep link callback
  const processCallbackUrl = async (url: string) => {
    if (!url || !url.startsWith("tripplanner://")) return;
    if (isProcessingRef.current) return;
    isProcessingRef.current = true;

    try {
      setIsAuthenticating(true);
      console.log("🔗 Processing Clerk callback URL:", url);
      const params = parseDeepLinkUrl(url);

      if (params.error || params.error_description) {
        throw new Error(params.error_description || params.error || "Authentication was cancelled");
      }

      const sessionId = getCreatedSessionId(params);
      if (!sessionId) {
        console.warn("No created session found in URL params:", params);
        return;
      }

      if (lastProcessedSessionRef.current === sessionId) {
        console.log("Session already processed:", sessionId);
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
      await syncWithNeon(profile);
    } catch (err: any) {
      console.error("Error processing Clerk OAuth callback:", err);
      Alert.alert("Sign-in failed", err?.message || "Could not complete sign in. Please try again.");
    } finally {
      setIsAuthenticating(false);
      isProcessingRef.current = false;
    }
  };

  // Restore stored session & setup Deep Link listeners on launch
  useEffect(() => {
    const restoreSession = async () => {
      try {
        const stored = await AsyncStorage.getItem(USER_STORAGE_KEY);
        if (stored) {
          const parsed = JSON.parse(stored) as UserProfile;
          if (!parsed.sessionId) {
            await AsyncStorage.removeItem(USER_STORAGE_KEY);
            return;
          }

          const sessionResponse = await fetch(`${BACKEND_URL}/api/auth/clerk-session`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ sessionId: parsed.sessionId }),
          });
          const sessionData = await sessionResponse.json().catch(() => null);

          if (!sessionResponse.ok || !sessionData?.user) {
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
        }
      } catch (err) {
        console.warn("Failed to restore auth session:", err);
      } finally {
        setIsInitialLoading(false);
      }
    };
    restoreSession();

    // 1. Listen for incoming deep links when app is running in background/foreground
    const subscription = Linking.addEventListener("url", ({ url }) => {
      console.log("🔗 Incoming deep link URL:", url);
      if (url && url.startsWith("tripplanner://")) {
        processCallbackUrl(url);
      }
    });

    // 2. Check if app was cold-launched from an OAuth deep link
    Linking.getInitialURL().then((initialUrl) => {
      if (initialUrl && initialUrl.startsWith("tripplanner://")) {
        console.log("🔗 Cold-launched deep link URL:", initialUrl);
        processCallbackUrl(initialUrl);
      }
    });

    return () => {
      subscription.remove();
    };
  }, []);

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

        console.log("[OAuth] InAppBrowser result:", authResult);
        if (authResult.type === "success" && authResult.url) {
          await processCallbackUrl(authResult.url);
        } else if (authResult.type === "cancel" || authResult.type === "dismiss") {
          setIsAuthenticating(false);
        }
      } else {
        await Linking.openURL(oauthUrl);
      }
    } catch (err: any) {
      console.warn(`[OAuth] Error starting ${strategy} flow:`, err);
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
    try {
      await AsyncStorage.removeItem(USER_STORAGE_KEY);
      setUser(null);
      lastProcessedSessionRef.current = null;
      SentryTracker.setUser(null);
      if (await InAppBrowser.isAvailable()) {
        InAppBrowser.closeAuth();
      }
    } catch (err) {
      console.warn("Error signing out:", err);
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
