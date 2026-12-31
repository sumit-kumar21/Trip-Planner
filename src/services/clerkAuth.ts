/**
 * Clerk Authentication Service for Bare React Native CLI
 * Handles Clerk Account Portal sign-in callbacks for the native app.
 */

export interface ClerkUser {
  clerkId: string;
  name: string;
  email: string;
  avatarUrl?: string;
  provider?: string;
}

export const CLERK_PUBLISHABLE_KEY =
  process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ||
  process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY ||
  "pk_test_bGVuaWVudC1waXJhbmhhLTQ2MzYuY2xlcmsuYWNjb3VudHMuZGV2JA";

export const CLERK_FAPI_HOST = "lenient-piranha-4636.clerk.accounts.dev";
export const CLERK_ACCOUNT_PORTAL = "https://lenient-piranha-4636.accounts.dev";

export const DEEP_LINK_SCHEME = "tripplanner";
export const REDIRECT_URL = `${DEEP_LINK_SCHEME}://sso-callback`;

/**
 * Decodes a base64 string safely across mobile JS engines
 */
export function base64Decode(str: string): string {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=";
  let output = "";
  str = String(str).replace(/=+$/, "");
  for (
    let bc = 0, bs = 0, buffer, idx = 0;
    (buffer = str.charAt(idx++));
    ~buffer && ((bs = bc % 4 ? bs * 64 + buffer : buffer), bc++ % 4)
      ? (output += String.fromCharCode(255 & (bs >> ((-2 * bc) & 6))))
      : 0
  ) {
    buffer = chars.indexOf(buffer);
  }
  return output;
}

/**
 * Decodes a standard JWT payload
 */
export function decodeJwtPayload(jwt: string): any {
  try {
    const parts = jwt.split(".");
    if (parts.length < 2) return null;
    let base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    while (base64.length % 4) {
      base64 += "=";
    }
    const decoded = base64Decode(base64);
    return JSON.parse(decoded);
  } catch (e) {
    return null;
  }
}

import { API_BASE_URL } from "./api";

export const getBridgeRedirectUrl = () => `${API_BASE_URL}/api/auth/callback`;

/**
 * Generates the OAuth URL for Google or Apple via Clerk FAPI
 */
export async function getClerkOAuthUrl(
  strategy: "oauth_google" | "oauth_apple" = "oauth_google"
): Promise<string> {
  // 1. Try our backend endpoint first (clean FAPI request with no mobile cookie pollution).
  // Backend must also be reachable to verify the callback session at /api/auth/clerk-session.
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 8000);

  let backendRes: Response;
  try {
    backendRes = await fetch(`${API_BASE_URL}/api/auth/oauth-url?strategy=${strategy}`, {
      signal: controller.signal,
    });
  } catch (backendErr: any) {
    clearTimeout(timeoutId);
    console.warn("Backend oauth-url unreachable:", backendErr);
    throw new Error(
      `Cannot connect to Trip Planner server (${API_BASE_URL}). Please make sure the backend server is running.`
    );
  } finally {
    clearTimeout(timeoutId);
  }

  if (backendRes.ok) {
    const data = await backendRes.json();
    if (data?.url) {
      return data.url;
    }
  }

  // 2. Direct FAPI fallback only if backend is reachable but /oauth-url returned an unexpected status
  const body = new URLSearchParams({
    strategy,
    redirect_url: REDIRECT_URL,
  });

  const response = await fetch(`https://${CLERK_FAPI_HOST}/v1/client/sign_ins`, {
    method: "POST",
    credentials: "omit",
    headers: {
      Authorization: `Bearer ${CLERK_PUBLISHABLE_KEY}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: body.toString(),
  });

  const data = await response.json().catch(() => null);
  if (response.ok) {
    const externalUrl =
      data?.response?.first_factor_verification?.external_verification_redirect_url ||
      data?.client?.sign_in?.first_factor_verification?.external_verification_redirect_url;
    if (externalUrl) {
      return externalUrl;
    }
  }

  const clerkErrorMsg =
    data?.errors?.[0]?.long_message ||
    data?.errors?.[0]?.message ||
    "Failed to start Google/Apple OAuth sign-in.";
  throw new Error(clerkErrorMsg);
}

/**
 * Generates the Hosted Account Portal Sign-In URL
 */
export function getClerkAccountPortalUrl(): string {
  const params = new URLSearchParams({
    redirect_url: REDIRECT_URL,
  });
  return `${CLERK_ACCOUNT_PORTAL}/sign-in?${params.toString()}`;
}

/**
 * Parses query parameters from a deep-link callback URL
 */
export function parseDeepLinkUrl(url: string): Record<string, string> {
  const params: Record<string, string> = {};
  try {
    const queryString = url.includes("?") ? url.split("?")[1].split("#")[0] : "";
    const hashString = url.includes("#") ? url.split("#")[1] : "";
    const parsePart = (part: string) => {
      if (!part) return;
      const pairs = part.split("&");
      for (const pair of pairs) {
        const [k, ...valueParts] = pair.split("=");
        const v = valueParts.join("=");
        if (k) {
          params[decodeURIComponent(k)] = v ? decodeURIComponent(v.replace(/\+/g, " ")) : "";
        }
      }
    };
    parsePart(queryString);
    parsePart(hashString);
  } catch (err) {
    console.warn("Failed to parse callback deep link:", err);
  }
  return params;
}

export function getCreatedSessionId(params: Record<string, string>): string | null {
  return (
    params.created_session_id ||
    params.__clerk_created_session ||
    params.createdSessionId ||
    params.session_id ||
    params.sid ||
    params.session ||
    null
  );
}
