"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.authRouter = void 0;
const express_1 = require("express");
const backend_1 = require("@clerk/backend");
exports.authRouter = (0, express_1.Router)();
exports.authRouter.post("/clerk-session", async (req, res) => {
    try {
        const { sessionId } = req.body;
        const secretKey = process.env.CLERK_SECRET_KEY;
        if (!sessionId || !/^sess_[A-Za-z0-9_-]+$/.test(sessionId)) {
            return res.status(400).json({ error: "A valid Clerk sessionId is required" });
        }
        if (!secretKey) {
            return res.status(500).json({ error: "CLERK_SECRET_KEY is not configured" });
        }
        const clerk = (0, backend_1.createClerkClient)({ secretKey });
        const session = await clerk.sessions.getSession(sessionId);
        if (session.status !== "active") {
            return res.status(401).json({ error: "Clerk session is not active" });
        }
        const user = await clerk.users.getUser(session.userId);
        const email = user.primaryEmailAddress?.emailAddress || user.emailAddresses[0]?.emailAddress;
        if (!email) {
            return res.status(422).json({ error: "Clerk user has no email address" });
        }
        return res.json({
            user: {
                clerkId: user.id,
                name: [user.firstName, user.lastName].filter(Boolean).join(" ") || email.split("@")[0],
                email,
                avatarUrl: user.imageUrl,
            },
        });
    }
    catch (error) {
        console.error("Error verifying Clerk session:", error);
        return res.status(401).json({ error: "Invalid or expired Clerk session" });
    }
});
exports.authRouter.get("/oauth-url", async (req, res) => {
    try {
        const strategy = req.query.strategy || "oauth_google";
        const redirectUrl = "tripplanner://sso-callback";
        const publishableKey = process.env.CLERK_PUBLISHABLE_KEY ||
            "pk_test_bGVuaWVudC1waXJhbmhhLTQ2MzYuY2xlcmsuYWNjb3VudHMuZGV2JA";
        const body = new URLSearchParams({
            strategy,
            redirect_url: redirectUrl,
        });
        const response = await fetch("https://lenient-piranha-4636.clerk.accounts.dev/v1/client/sign_ins", {
            method: "POST",
            headers: {
                Authorization: `Bearer ${publishableKey}`,
                "Content-Type": "application/x-www-form-urlencoded",
            },
            body: body.toString(),
        });
        if (!response.ok) {
            const errText = await response.text();
            console.error("[Backend] Clerk FAPI error:", response.status, errText);
            return res.status(response.status).json({ error: "Failed to generate OAuth URL" });
        }
        const data = await response.json();
        const externalUrl = data?.response?.first_factor_verification?.external_verification_redirect_url ||
            data?.client?.sign_in?.first_factor_verification?.external_verification_redirect_url;
        if (!externalUrl) {
            return res.status(500).json({ error: "No external verification URL in Clerk response" });
        }
        return res.json({ url: externalUrl });
    }
    catch (error) {
        console.error("[Backend] OAuth URL generation error:", error);
        return res.status(500).json({ error: error.message || "Internal server error" });
    }
});
exports.authRouter.get("/callback", (req, res) => {
    const query = req.url.includes("?") ? req.url.substring(req.url.indexOf("?")) : "";
    const target = `tripplanner://sso-callback${query}`;
    res.send(`
    <!DOCTYPE html>
    <html>
      <head>
        <title>Redirecting to Trip Planner...</title>
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100vh; margin: 0; background: #0f172a; color: white; text-align: center; padding: 20px; }
          .card { background: #1e293b; padding: 32px 24px; border-radius: 16px; box-shadow: 0 4px 20px rgba(0,0,0,0.4); max-width: 400px; width: 100%; }
          .btn { background: #3b82f6; color: white; padding: 14px 28px; border-radius: 9999px; text-decoration: none; font-weight: 600; margin-top: 24px; display: inline-block; font-size: 16px; }
          .spinner { width: 36px; height: 36px; border: 3px solid rgba(255,255,255,0.2); border-top-color: #3b82f6; border-radius: 50%; animation: spin 0.8s linear infinite; margin: 0 auto 16px auto; }
          @keyframes spin { to { transform: rotate(360deg); } }
        </style>
      </head>
      <body>
        <div class="card">
          <div class="spinner"></div>
          <h2>Authentication Successful!</h2>
          <p style="color: #94a3b8; font-size: 14px; margin-top: 8px;">Taking you back to Trip Planner...</p>
          <a class="btn" href="${target}">Open Trip Planner</a>
        </div>
        <script>
          window.location.href = "${target}";
          setTimeout(function() {
            window.location.href = "${target}";
          }, 300);
        </script>
      </body>
    </html>
  `);
});
