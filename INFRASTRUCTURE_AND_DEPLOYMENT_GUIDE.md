# Infrastructure, Free Tier Limits, Store Launch & Self-Hosting Guide

**Project:** AI Trip Planner (`Trip_Planner`)  
**Last Updated:** November 2026  

This document explains every technology, database, server, and third-party service used in the **AI Trip Planner** project. It covers:
1. **What is currently used** in the codebase and where it lives.
2. **Exact free-tier limits** and whether anything expires or pauses.
3. **Real-world usage expectations** (personal/testing vs. public launch).
4. **Google Play Store & Apple App Store launch checklist**.
5. **Self-hosting blueprint** (how to replace third-party SaaS platforms and run everything on your own cloud VPS).

---

## 1. Current Tech Stack & Services Used

| Layer | Technology / Service | Where It Is Configured / Used |
| :--- | :--- | :--- |
| **Mobile App** | React Native `0.88.1` (Bare CLI), React `19.3.0` | `package.json`, `src/` |
| **Backend Server** | Node.js + Express `^4.21.2` + TypeScript | `server/src/index.ts`, `server/package.json` |
| **Database & ORM** | Neon Serverless PostgreSQL + Drizzle ORM `^0.38.3` | `server/src/db/index.ts`, `server/src/db/schema.ts` |
| **Authentication** | Clerk (`@clerk/backend` `^1.21.6`) + Svix (`^1.99.1`) | `src/services/clerkAuth.ts`, `server/src/routes/auth.ts`, `server/src/routes/webhooks.ts` |
| **Background Jobs** | Inngest (`^3.30.0`) | `server/src/inngest/client.ts`, `server/src/inngest/functions.ts` |
| **AI Engine** | Google Gemini API (`@google/generative-ai`, `gemini-3.5-flash-lite`) | `server/src/lib/gemini.ts` |
| **Image Optimization** | ImageKit + Unsplash URLs | `server/src/lib/imagekit.ts` |
| **Maps** | `react-native-maps` (Google Maps SDK / Apple Maps) | `package.json`, `android/app/src/main/AndroidManifest.xml` |
| **Error Monitoring** | Sentry (`@sentry/node` + mobile `SentryTracker`) | `server/src/index.ts`, `src/services/sentry.ts` |
| **Local Tunneling** | Ngrok (development only) | Used locally to forward Clerk webhooks to `localhost:3000` |

---

## 2. Free Tier Limits & Expiration Behavior

### Will the project stop working after 20–30 days?
**No.** None of the services in this project are on a 20-day or 30-day expiring free trial. They use **forever-free tiers with monthly or rate-based usage caps**. However, requests can **pause, sleep, or return errors** if you hit a monthly quota or run a free cloud server that sleeps on inactivity.

### Detailed Service-by-Service Limits

#### 1. Neon Serverless PostgreSQL (Database)
* **Storage Limit:** `1 GB` per project (`20 GB` total across all projects on an account).
* **Compute Limit:** `100 CU-hours / month` per project.
* **Data Transfer (Egress):** `5 GB / month`.
* **Auto-Suspend (Sleep):** Free-tier compute automatically suspends after **5 minutes of inactivity** and wakes up automatically (~0.5–1 second) on the next query.
* **What happens if the limit is exceeded:** Write operations are blocked if `1 GB` storage is full, or database compute pauses until the next billing cycle if `100 CU-hours` are exhausted.

#### 2. Google Gemini API (`gemini-3.5-flash-lite`)
* **Requests Per Minute (RPM):** `15 RPM`
* **Requests Per Day (RPD):** `500 RPD` *(resets daily at midnight Pacific Time)*
* **Tokens Per Minute (TPM):** `250,000 TPM`
* **Data Privacy Note:** On the free tier, prompts/responses may be used by Google to improve products. Enabling pay-as-you-go billing removes this and increases rate limits.
* **What happens if the limit is exceeded:** The app will not crash, but AI trip generation, refinement, and assistant chat will fail with `429 Too Many Requests` until the minute/day quota resets.

#### 3. Clerk (Authentication) & Svix (Webhooks)
* **Free Plan Limit:** `50,000 Monthly Retained Users (MRU) / month` per application *(users who return at least 24 hours after signing up)*.
* **Important Note:** Currently, the app uses **Development keys** (`pk_test_...` / `sk_test_...` in `src/services/clerkAuth.ts`). Development instances are for testing only. Before launching to the Play Store or App Store, you must switch to **Production keys** (`pk_live_...`), which still include the 50,000 MRU free tier.

#### 4. Inngest (Background Job Queue)
* **Local Development (`isDev: true`):** Unlimited and free when running locally via `inngest-cli` (`port 8288`).
* **Inngest Cloud (Production Free Tier):**
  * `50,000 executions / month` *(each function start + each `step.run()` counts as an execution)*.
  * `500,000 events / month`.
  * `5` concurrent steps.
* **What happens if the limit is exceeded:** Background jobs (`trip.generate`, `trip.refine`, `syncUserCreated`) are throttled or paused until the monthly reset.

#### 5. ImageKit (Cover Photos & Optimization)
* **Bandwidth Limit:** `20 GB / month` *(resets monthly)*.
* **Media Library Storage:** `3 GB` total.
* **What happens if the limit is exceeded:** On the free plan, image delivery stops once `20 GB` bandwidth is consumed until the next billing cycle. The app itself will not crash.

#### 6. Google Maps Platform (`react-native-maps`)
* **Mobile Maps SDK (Android & iOS map rendering):** **Unlimited free** for basic map display.
* **Additional APIs (if added later, e.g., Places, Directions, Geocoding):** `10,000 free requests / month` per SKU (Essentials tier).
* **Note:** Google Cloud requires an active billing account on production keys and proper app restrictions (SHA-1 + package name / Bundle ID).

#### 7. Sentry (Error Tracking)
* **Free Developer Plan:** `5,000 errors / month`, `5 million` performance spans, `50` session replays, `5 GB` logs (30-day retention).
* **What happens if the limit is exceeded:** Sentry simply drops extra error reports until next month. It will **never** pause or crash your app.

#### 8. Backend Hosting (`server/`) & Ngrok
* **Current State:** `server/` runs locally on your Mac (`http://localhost:3000` / `http://10.0.2.2:3000`). Local execution has no limits.
* **Free Cloud Hosting (e.g., Render Free Tier):** Servers sleep after **15 minutes of inactivity**, causing a **30–50 second cold-start delay** on the first request.
* **Ngrok:** Only needed during local development to expose `localhost:3000` to Clerk webhooks. It is **not needed** once deployed to a cloud server.

---

## 3. Will It Run Normally? (Real-World Usage)

### Scenario A: Personal Use, Portfolio, or Small Group (1–50 Users)
* **Status:** **100% Safe — runs normally without hitting limits.**
* **Why:**
  * Generating or refining a trip uses **1 Gemini request**. Even 20–30 trips/day stays far below `500 RPD`.
  * Neon DB sleeps after 5 minutes of inactivity, so light/moderate daily use consumes roughly `5–15 CU-hours/month` out of `100`.
  * Clerk, Inngest, ImageKit, and Sentry will typically use less than `5–10%` of their free allowances.

### Scenario B: Public Launch (500+ Daily Active Users)
* **First Bottlenecks:**
  1. **Gemini API (`15 RPM` / `500 RPD`):** Concurrent users generating trips at the same time will trigger `429` rate-limit errors unless you enable pay-as-you-go billing.
  2. **Free Backend Hosting Sleep:** A sleeping free-tier server (e.g., Render Free) will cause timeouts (such as the 8-second timeout in `src/services/clerkAuth.ts`). Switch to an always-on server plan (`~$5–$7/month`).

---

## 4. Play Store & App Store Launch Checklist

Before publishing to **Google Play Store** or **Apple App Store**, complete these steps:

### Step 1: Deploy the Backend (`server/`)
1. Host `server/` on a cloud platform (**Render, Railway, Fly.io, Koyeb, or a VPS**) using `npm run build` and `npm start`. Prefer an **always-on** plan for production.
2. Configure production environment variables (`DATABASE_URL`, `CLERK_SECRET_KEY`, `CLERK_WEBHOOK_SECRET`, `GEMINI_API_KEY`, `IMAGEKIT_*`, `SENTRY_DSN`, `NODE_ENV=production`).
3. Connect **Inngest Cloud**: With `NODE_ENV=production`, `isDev` in `server/src/inngest/client.ts` becomes `false`. Sync `https://<your-live-domain>/api/inngest` in Inngest Cloud and add `INNGEST_EVENT_KEY` & `INNGEST_SIGNING_KEY`.
4. Update **Clerk Webhooks**: Replace the Ngrok URL in Clerk Dashboard with `https://<your-live-domain>/api/webhooks/clerk`.

### Step 2: Update Mobile App Configuration
1. **Live API URL:** In `src/services/api.ts`, replace `http://10.0.2.2:3000` / `http://localhost:3000` with your live HTTPS backend URL (`https://api.yourdomain.com`).
2. **Clerk Production Keys:** Switch Clerk Dashboard to Production, configure Google/Apple OAuth, and update `CLERK_PUBLISHABLE_KEY`, `CLERK_FAPI_HOST`, and `CLERK_ACCOUNT_PORTAL` in `src/services/clerkAuth.ts` to use your `pk_live_...` production values.
3. **Restrict Google Maps Key:** In Google Cloud Console, restrict the API key in `android/app/src/main/AndroidManifest.xml` to your Android package name + release SHA-1 fingerprint (and iOS Bundle ID).

### Step 3: Store Accounts, Builds & Mandatory Policies
1. **Developer Accounts:**
   * Google Play Console: **$25** one-time fee.
   * Apple Developer Program: **$99 / year**.
2. **Release Builds:**
   * Configure app name, icons, splash screen, Android `applicationId` + Release Keystore (`.aab`), and iOS Bundle ID + Provisioning Profiles (`.ipa` via Xcode).
3. **Privacy Policy & In-App Account Deletion (Mandatory):**
   * Provide a public **Privacy Policy URL** disclosing data usage (Clerk, Neon DB, Gemini AI, Sentry).
   * Ensure an **in-app Delete Account** button is accessible in Profile/Settings (required by Apple App Store and Google Play).

---

## 5. Self-Hosting Blueprint (No Third-Party SaaS Dependencies)

If you want **full ownership** — renting only **one Cloud Linux VPS** (e.g., DigitalOcean, Hetzner, AWS EC2, Contabo) with a domain name and SSL (Nginx/Caddy) — here is exactly how to replace each third-party service:

### Architecture Comparison

| Component | Current Setup (SaaS) | Self-Hosted Setup (On Your VPS) |
| :--- | :--- | :--- |
| **API Server** | Local Mac (`localhost:3000`) | Node.js + Express + PM2 or Docker + Nginx |
| **Database** | Neon Cloud PostgreSQL | Self-hosted **PostgreSQL** (`pg` driver) |
| **Auth & Sync** | Clerk + Svix Webhooks | Custom **JWT + Google/Apple OAuth** |
| **Job Queue** | Inngest | **Redis + BullMQ** |
| **Images** | ImageKit | Local VPS Storage or **MinIO + `sharp`** |
| **Monitoring** | Sentry Cloud | Self-hosted **GlitchTip** or Pino Logs |
| **AI Engine** | Google Gemini API | Gemini API *(or GPU VPS + Ollama — see note below)* |

### Exact Implementation Steps

1. **PostgreSQL (Replacing Neon):**
   * Install PostgreSQL directly on your VPS (or run via Docker Compose).
   * In `server/src/db/index.ts`, replace `@neondatabase/serverless` with standard `pg.Pool` (`drizzle-orm/node-postgres`). Note that `pg` is already listed in `server/package.json`.
   * Point `DATABASE_URL` to your VPS PostgreSQL instance and run `npm run db:migrate`. Your Drizzle schema (`server/src/db/schema.ts`) stays unchanged.

2. **Custom Auth (Replacing Clerk & Svix):**
   * Create OAuth credentials directly in **Google Cloud Console** (and **Apple Developer Portal**).
   * Build backend auth routes (using `jsonwebtoken` + `google-auth-library` or `better-auth`) that verify the OAuth token, insert/update the user directly in your PostgreSQL `users` table, and issue your own JWT tokens.
   * Remove Clerk webhooks (`svix` and `/api/webhooks/clerk`) since user creation happens directly on your server.
   * Update `src/services/clerkAuth.ts` and `src/services/authContext.tsx` to call your server's auth endpoints.

3. **Redis + BullMQ (Replacing Inngest):**
   * Install **Redis** on your VPS.
   * Replace Inngest functions in `server/src/inngest/functions.ts` with **BullMQ** queues and workers (`trip.generate`, `trip.refine`).
   * Remove the `/api/inngest` route from `server/src/index.ts`.

4. **Local Storage / MinIO + `sharp` (Replacing ImageKit):**
   * Store cover images on your VPS disk (or self-hosted **MinIO**) and serve them via Nginx.
   * Use the Node.js **`sharp`** library to resize and convert images to WebP.

5. **GlitchTip or Pino Logs (Replacing Sentry Cloud):**
   * Run **GlitchTip** (open-source, Sentry-compatible) via Docker on your VPS and point your existing `@sentry/node` and mobile DSN to it — no SDK changes required.
   * Alternatively, log errors locally using `pino` / `winston` or store them in a PostgreSQL error table.

### Two Practical Exceptions to Keep in Mind
1. **AI Model (Google Gemini API):** Running an LLM yourself (via Ollama or vLLM with Llama/Qwen) requires an expensive **GPU VPS** (`~$50–$200+/month`). For most apps, keeping the **Gemini API** (or OpenAI API) is far more cost-effective and reliable.
2. **Maps (`react-native-maps`):** Android uses Google Maps SDK and iOS uses Apple Maps SDK (both free for basic map rendering). If you want zero dependency on Google/Apple map services as well, you can switch to **OpenStreetMap** using `@maplibre/maplibre-react-native`.
