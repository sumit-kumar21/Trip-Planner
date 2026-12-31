# System Architecture & Technical Reference Manual
**Project:** AI Trip Planner (Mobile App + Cloud Backend)  
**Author:** Engineering Team  
**Last Updated:** November 2026  
**Document Status:** Living Technical Specification (Active)

---

## 1. Executive Summary & Vision

The **AI Trip Planner** is a production-grade, event-driven travel itinerary generator. The architecture is purposefully split into:
1. **A high-performance Bare React Native Mobile Client** (iOS & Android) featuring smooth animations, custom design tokens, in-app OAuth authentication, and offline resilience.
2. **An Event-Driven TypeScript Backend** powered by Node.js, Express, Neon Serverless PostgreSQL, Drizzle ORM, and Inngest background orchestration.
3. **An Autonomous AI Engine** utilizing Google Gemini to generate structured, personalized day-by-day travel plans, budgets, and recommendations.

This document serves as the single source of truth for the system's architecture, dependencies, data flows, operational commands, and extension guidelines.

---

## 2. High-Level System Architecture

```mermaid
flowchart TD
    subgraph Client ["Mobile Client (React Native 0.88 - Bare CLI)"]
        UI["Mobile UI / Screens\n(Home, Plan Trip, Feed, Profile)"]
        AuthCtx["AuthContext\n(Dual-phase Loading & Session Cache)"]
        InAppBrowser["InAppBrowser\n(Chrome Custom Tabs / ASWebAuth)"]
    end

    subgraph Auth ["Identity & Access Management"]
        Clerk["Clerk Auth Service\n(Google & Apple OAuth + FAPI)"]
        ClerkWebhook["Clerk Webhooks\n(user.created, user.updated)"]
    end

    subgraph Tunnel ["Development Gateway"]
        Ngrok["Ngrok Secure Tunnel\n(https://*.ngrok-free.dev)"]
    end

    subgraph Server ["Backend API (Node.js + Express + TypeScript)"]
        Router["Express Routers\n(/api/auth, /api/trips, /api/users)"]
        WebhookHandler["Svix Webhook Verifier\n(/api/webhooks/clerk)"]
        InngestClient["Inngest Client & Serve Handler\n(/api/inngest)"]
        Sentry["Sentry Distributed Tracing\n(@sentry/node)"]
    end

    subgraph Orchestration ["Background Job Queue"]
        InngestServer["Inngest Engine / Dev Server\n(Port 8288 - Event Broker)"]
        SyncWorker["syncUserFunction\n(Clerk -> Neon DB Upsert)"]
        TripWorker["tripGenerateFunction\n(Gemini AI Multi-Step Workflow)"]
    end

    subgraph Intelligence ["AI Engine"]
        Gemini["Google Gemini 1.5 Flash/Pro\n(Structured JSON Itineraries)"]
    end

    subgraph Storage ["Persistence Layer"]
        Drizzle["Drizzle ORM\n(Type-Safe Schemas & Queries)"]
        NeonDB[("Neon Serverless PostgreSQL\n(AWS us-east-2 / Pooler)")]
    end

    %% Client flows
    UI --> AuthCtx
    AuthCtx -->|1. Get OAuth Consent URL| Router
    Router -->|2. Generate URL without cookies| Clerk
    AuthCtx -->|3. Open Browser| InAppBrowser
    InAppBrowser -->|4. Consent & Redirect\ntripplanner://sso-callback| AuthCtx
    
    %% Webhook sync flow
    Clerk -->|5. Fire Webhook| ClerkWebhook
    ClerkWebhook -->|6. POST /api/webhooks/clerk| Ngrok
    Ngrok --> WebhookHandler
    WebhookHandler -->|7. Verify Cryptographic Sig| InngestClient
    InngestClient -->|8. Dispatch clerk/user.created| InngestServer
    InngestServer -->|9. Execute background step| SyncWorker
    SyncWorker --> Drizzle
    Drizzle --> NeonDB

    %% Trip generation flow
    Router -->|Trigger Trip Job| InngestServer
    InngestServer --> TripWorker
    TripWorker -->|Prompt Gemini| Gemini
    Gemini -->|Structured Itinerary| TripWorker
    TripWorker -->|Persist Trip & Activities| Drizzle
```

---

## 3. Technology Stack Breakdown & Rationale

| Layer | Technology | Version | Purpose & Rationale |
| :--- | :--- | :--- | :--- |
| **Mobile Core** | React Native (Bare CLI) | `0.88.1` / React 19 | Full native control with React Native New Architecture enabled; avoids Expo sandbox constraints for custom native modules. |
| **In-App Web Auth**| `react-native-inappbrowser-reborn` | `^3.7.1` | Renders native Chrome Custom Tabs (Android) and `ASWebAuthenticationSession` (iOS) for smooth OAuth authentication. |
| **Identity / Auth**| Clerk | `^1.21.6` | Turnkey user identity, Google/Apple OAuth, session issuance, and user lifecycle events. |
| **Backend Runtime**| Node.js / Express | `v22+` / `^4.21.2` | High-throughput async REST server with TypeScript (`tsx watch`) for instant hot reload. |
| **Database** | Neon Serverless PostgreSQL | PostgreSQL 16 | Auto-scaling serverless Postgres with WebSocket connection pooling (`@neondatabase/serverless`). |
| **ORM / Migration**| Drizzle ORM | `^0.38.3` | Zero-overhead, type-safe SQL-first ORM with instant schema inference and zero cold-start penalty. |
| **Job Queue** | Inngest | `^3.30.0` | Serverless background job queue and workflow orchestrator. Handles automatic retries, step caching, and dead-letter queues. |
| **Webhook Security**| Svix | `^1.99.1` | Cryptographic signature verification (`svix-id`, `svix-timestamp`, `svix-signature`) with raw body hashing. |
| **Artificial Intel**| Google Gemini AI | `@google/generative-ai` | Fast, high-context LLM (Gemini 1.5 Flash) for generating structured JSON travel itineraries. |
| **Observability** | Sentry | `@sentry/node` & React Native | Unified end-to-end exception tracking and performance tracing across mobile and server. |
| **Tunneling** | Ngrok | `5.0+` | Exposes local Express server (`localhost:3000`) to the public internet for Clerk webhook ingestion. |

---

## 4. Deep-Dive Component Workflows

### 4.1. Mobile Authentication & Flicker-Free Sign-In
To prevent flash-of-unauthenticated-screen and Android cookie isolation errors:
1. **OAuth URL Generation:** The mobile app calls backend `/api/auth/oauth-url?strategy=oauth_google`. The Node backend uses Clerk FAPI to generate a clean consent URL with zero ambient browser cookies, avoiding the `dev_browser_unauthenticated` error.
2. **Deep-Linking Redirection:** The native browser redirects to `tripplanner://sso-callback?created_session_id=sess_...`. Both `AndroidManifest.xml` (`<data android:scheme="tripplanner" />`) and iOS `Info.plist` capture this URI.
3. **Dual-Phase Loading in `authContext.tsx`:**
   - `isInitialLoading`: Active only on cold start while reading AsyncStorage tokens.
   - `isAuthenticating`: Set to `true` during the OAuth handshake and maintained **until** `user` state is populated.
   - `RootNavigator.tsx` checks `isInitialLoading` rather than tearing down the navigation tree, guaranteeing an uninterrupted transition to `Dashboard`.

### 4.2. Clerk-to-Neon Asynchronous User Synchronization
When a user signs up via Google or Apple:
```text
[User Signs In]
       │
       ▼
[Clerk Issues Identity] ──► Fires Webhook (user.created)
                                    │
                                    ▼
                          [Ngrok Public Tunnel]
                                    │
                                    ▼
                     [Express: /api/webhooks/clerk]
                                    │
                   (Svix Signature Verification: PASS)
                                    │
                                    ▼
                   [Inngest Client: inngest.send]
                      Event: "clerk/user.created"
                                    │
                                    ▼
                   [Inngest Background Orchestrator]
                      Function: "syncUserFunction"
                                    │
                                    ▼
                         [Step: upsert-user-in-neon]
                      Drizzle: INSERT INTO users ...
                      ON CONFLICT (clerk_id) DO UPDATE
                                    │
                                    ▼
                         [Neon Database: Saved ✅]
```

### 4.3. High-Frequency Heartbeat Optimization
Inngest Dev Server sends a health check (`PUT /api/inngest`) every 5 seconds. To prevent terminal log flooding without impacting telemetry, `server/src/index.ts` silences high-frequency polling logs:
```typescript
if (req.originalUrl.startsWith("/api/inngest") && req.method === "PUT") {
  return; // Suppress repetitive heartbeat output from console
}
```

### 4.4. Backend Execution Mechanics & Lifecycle (Backend Kaise Chal Raha Hai)

The backend server is structured as a resilient, decoupled microservice. Here is the step-by-step lifecycle of how it initializes, handles traffic, and executes background tasks:

```text
[1. Bootstrap / tsx watch]
          │
          ├── Loads .env (DATABASE_URL, CLERK_KEYS, GEMINI_API_KEY, SENTRY_DSN)
          ├── Initializes Sentry Observability (@sentry/node)
          ├── Sets up Express App on PORT 3000
          │
[2. Middleware Pipeline]
          │
          ├── CORS Middleware (Cross-origin support)
          ├── express.json with req.rawBody buffer capture (Required for Svix Webhook signature hashing)
          └── Smart Request Logger (Calculates latency ms, filters high-frequency Inngest heartbeats)
          │
[3. Storage & Database Connection]
          │
          ├── Neon Serverless PostgreSQL Pooler connection established via WebSockets (ws)
          └── Drizzle ORM acts as the type-safe data access layer (zero cold-start overhead)
          │
[4. Inngest Background Worker Engine Mount]
          │
          └── app.use("/api/inngest", serve({ client: inngest, functions: [...] }))
              └── Registers:
                  - tripGenerateFunction (Multi-step AI trip planner)
                  - tripRefineFunction (AI refinement bottom sheet)
                  - syncUserFunction (Clerk user -> Neon upsert)
              └── Exposes GET, POST, PUT handlers for the Inngest CLI/Cloud executor
          │
[5. Modular Route Dispatchers]
          │
          ├── /api/auth     -> Clerk OAuth consent URL generator (cleans browser session)
          ├── /api/webhooks -> Svix-verified Clerk event listener
          ├── /api/trips    -> Trip CRUD operations & Gemini AI trigger
          ├── /api/users    -> Profile retrieval & user stats
          └── /api/assistant-> AI travel assistant chat streaming
          │
[6. Health Check & Monitoring]
          │
          └── /health -> Executes live SQL `SELECT 1 as connected` on Neon Postgres
                         Returns 200 OK with timestamp and database connection status
          │
[7. Error Catching & Sentry Reporting]
          │
          └── Global Error Middleware intercepts all uncaught errors, captures them to Sentry,
              and returns structured JSON error payloads without crashing the process.
```

#### How it Runs in Development vs Production:
* **Development Mode (`npm run dev`):**
  Uses `tsx watch src/index.ts`. `tsx` compiles TypeScript on-the-fly using esbuild (10-20x faster than traditional tsc-watch). The `watch` flag automatically detects file changes and reloads the server within milliseconds.
* **Production Mode (`npm run build` && `npm start`):**
  1. `npm run build`: Executes `tsc` to produce optimized JavaScript inside the `dist/` folder.
  2. `npm start`: Runs `node dist/index.js` as a native Node.js process with maximum performance and minimal memory footprint.

---

## 5. Database Schema (Drizzle ORM + PostgreSQL)

The database schema is defined in `server/src/db/schema.ts` and managed via `server/src/db/migrate.ts`.

```
                    ┌──────────────────────────────┐
                    │            users             │
                    ├──────────────────────────────┤
                    │ id (UUID, PK)                │
                    │ clerk_id (VARCHAR, UNIQUE)   │
                    │ email (VARCHAR, NOT NULL)    │
                    │ name (VARCHAR)               │
                    │ avatar_url (TEXT)            │
                    │ created_at (TIMESTAMP)       │
                    │ updated_at (TIMESTAMP)       │
                    └──────────────┬───────────────┘
                                   │ 1:N
                                   ▼
                    ┌──────────────────────────────┐
                    │            trips             │
                    ├──────────────────────────────┤
                    │ id (UUID, PK)                │
                    │ user_id (UUID, FK -> users)  │
                    │ destination (VARCHAR)        │
                    │ start_date (DATE)            │
                    │ end_date (DATE)              │
                    │ duration_days (INT)          │
                    │ travelers_count (INT)        │
                    │ budget_level (VARCHAR)       │
                    │ travel_pace (VARCHAR)        │
                    │ interests (TEXT[])           │
                    │ total_estimated_cost (NUM)   │
                    │ cover_image_url (TEXT)       │
                    │ status (VARCHAR)             │
                    │ created_at (TIMESTAMP)       │
                    └──────────────┬───────────────┘
                                   │ 1:N
                                   ▼
                    ┌──────────────────────────────┐
                    │        itinerary_days        │
                    ├──────────────────────────────┤
                    │ id (UUID, PK)                │
                    │ trip_id (UUID, FK -> trips)  │
                    │ day_number (INT)             │
                    │ theme_title (VARCHAR)        │
                    │ date (DATE)                  │
                    └──────────────┬───────────────┘
                                   │ 1:N
                                   ▼
                    ┌──────────────────────────────┐
                    │          activities          │
                    ├──────────────────────────────┤
                    │ id (UUID, PK)                │
                    │ itinerary_day_id (UUID, FK)  │
                    │ time_slot (VARCHAR)          │
                    │ title (VARCHAR)              │
                    │ description (TEXT)           │
                    │ cost (NUMERIC)               │
                    │ location_name (VARCHAR)      │
                    │ latitude (FLOAT)             │
                    │ longitude (FLOAT)            │
                    │ image_url (TEXT)             │
                    │ order_index (INT)            │
                    └──────────────────────────────┘
```

---

## 6. Environment Configuration (.env)

### 6.1. Backend Server (`server/.env`)
```bash
# Server Port
PORT=3000

# Neon Serverless PostgreSQL Database Connection
DATABASE_URL="postgresql://<user>:<password>@<neon-host>/neondb?sslmode=require"

# Clerk Authentication & Webhook Cryptography
CLERK_PUBLISHABLE_KEY=pk_test_...
CLERK_SECRET_KEY=sk_test_...
CLERK_WEBHOOK_SECRET=whsec_...

# Google Gemini AI Studio
GEMINI_API_KEY=AIzaSy...

# Sentry Application Performance Monitoring
SENTRY_DSN=https://...ingest.sentry.io/...
```

### 6.2. Mobile App (`.env`)
```bash
# Clerk Client Keys
CLERK_PUBLISHABLE_KEY=pk_test_...

# Backend API Endpoint
API_BASE_URL=http://localhost:3000

# Sentry Mobile DSN
SENTRY_DSN=https://...ingest.sentry.io/...
```

---

## 7. Developer Operations & Multi-Process Guide

To run the complete ecosystem locally, launch the following processes across separate terminal windows:

### Terminal 1: Backend Express Server
```bash
cd server
npm run dev
# Starts server on http://localhost:3000 with tsx hot-reloading
```

### Terminal 2: Inngest Background Worker Engine
```bash
# Run from repository root or server:
npx inngest-cli@latest dev -u http://localhost:3000/api/inngest
# Dev UI available at http://localhost:8288/runs
```

### Terminal 3: Ngrok Webhook Tunnel
```bash
# Exposes Express port 3000 to Clerk's cloud webhooks
ngrok http 3000
# Ensure Clerk Webhooks Dashboard has the active ngrok URL + /api/webhooks/clerk
```

### Terminal 4: React Native Metro Bundler
```bash
npm start -- --reset-cache
```

### Terminal 5: Mobile App Launch (Android / iOS)
```bash
# For Android:
npm run android

# For iOS:
npm run ios
```

---

## 8. Database Migration & Schema Updates

Whenever schema changes are introduced in `server/src/db/schema.ts`:

1. Update the table definitions in `server/src/db/schema.ts`.
2. Ensure `server/src/db/migrate.ts` contains the idempotent DDL (`CREATE TABLE IF NOT EXISTS` or `ALTER TABLE`).
3. Run the migration script:
   ```bash
   cd server
   npm run db:migrate
   ```
4. Verify table changes using database query utilities:
   ```bash
   npx tsx -e "import { db } from './src/db/index.js'; import { users } from './src/db/schema.js'; db.select().from(users).then(console.log);"
   ```

---

## 9. Engineering Best Practices & Extension Guide

### 9.1. Creating a New Background Job (Inngest)
1. Define the event payload interface in `server/src/inngest/client.ts`.
2. Create the step function in `server/src/inngest/functions.ts` using `inngest.createFunction(...)`.
3. Register the function inside `serve({...})` array in `server/src/index.ts`.
4. Trigger the event from any router using:
   ```typescript
   await inngest.send({
     name: "your/event.name",
     data: { ...payload },
   });
   ```

### 9.2. Adding a New Clerk Webhook Listener
1. In Clerk Dashboard -> **Webhooks**, enable the desired event type (e.g., `user.deleted`).
2. Add a `case "user.deleted":` block in `server/src/routes/webhooks.ts`.
3. Dispatch an Inngest background event to process database mutations asynchronously without blocking Clerk's HTTP timeout window.

---

*This document is continuously updated with every major architectural milestone.*






-> This task happens in future.


Bilkul sahi samjha aapne! Jab aap app ko real users ke liye launch karenge, tab aapko apne laptop par koi bhi terminal nahi chalana hoga — na server ke liye, na database ke liye, na ngrok ke liye.

1. Aapka Kya-Kya Already Cloud Par Hai?
Aapke project me yeh saari cheezein pehle se cloud par hosted hain (inhe terminal par chalane ki zaroorat nahi hoti):

Database: Neon Serverless PostgreSQL (cloud par hai)
Authentication: Clerk (cloud par hai)
AI Engine: Google Gemini API (cloud par hai)
Images & Error Tracking: ImageKit aur Sentry (cloud par hain)
Sirf server/ folder (Express API) abhi aapke Mac par locally chal raha hai.

2. Cloud Par Host Karne Ka Free Tarika & Kya Badlega
Aap server/ folder ko free cloud platforms (jaise Render, Koyeb, Fly.io, etc.) par deploy kar sakte hain:

Deploy karne ke baad aapko ek live HTTPS URL milega (jaise https://trip-planner-api.onrender.com).
Mobile app me 
API_BASE_URL
 ko 10.0.2.2:3000 / localhost:3000 ki jagah us live URL par set kar denge.
Ngrok ki zaroorat khatam: Clerk Dashboard me webhook URL seedha https://<your-live-domain>/api/webhooks/clerk daal denge.
Uske baad aapka laptop band bhi rahega toh bhi har user ke phone par login, trip generation aur database 24×7 kaam karenge.
3. Free Cloud Hosting Ke Time 3 Zaroori Baatein (Dhyan Rakhne Wali)
Free tier sleep (Cold Start): Render jaise free plans par 15 minute bina traffic ke server sleep ho jata hai, toh pehli request me ~30–50 seconds lag sakte hain (is case me 
clerkAuth.ts
 ka 8-second timeout badhana padega, ya always-on plan lena hoga).
Inngest config: 
server/src/inngest/client.ts
 me abhi isDev: true set hai. Cloud par deploy karte waqt ise NODE_ENV ke hisaab se configure karke Inngest Cloud (free tier available) se link karna hoga — halanki trip generation ke liye 
trips.ts
 me direct fallback bhi hai jo bina Inngest server ke chal jata hai.
Clerk Production Mode: Abhi Clerk Development mode (pk_test_...) me hai (jo testing ke liye free hai). Jab Play Store / App Store par public users ke liye launch karenge, tab Clerk me live domain / production keys (pk_live_...) setup karni hongi.
Pehle aap abhi emulator me app reload karke verify kar lein ki Continue with Google login ab smoothly kaam kar raha hai ya nahi — aur agar aap chahein toh main server/ ko cloud deployment (Render/Railway ready config + isDev fix) ke liye bhi prepare kar sakta hoon!
