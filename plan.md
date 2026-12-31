# AI Trip Planner - Master Execution Plan

> **Core Workflow Principle**:  
> `Plan first` → `Build small` → `Review with AI` → `Fix issues` → `Repeat`  
> 
> *Rule*: Build one feature at a time. Do not jump to the next feature until the current feature is implemented, self-checked, reviewed, and marked `[x] Completed`.

---

## Progress Overview

- [x] **Phase 1**: Backend Foundation & Database (Neon Postgres + Drizzle ORM)
- [x] **Phase 2**: Mobile Navigation Shell & Design System (React Native)
- [x] **Phase 3**: Clerk Authentication (Google & Apple OAuth + User Sync)
- [x] **Phase 4**: Home Screen & Trips Feed Dashboard
- [x] **Phase 5**: "Plan a Trip" Questionnaire Modal & Input Validation
- [x] **Phase 6**: Inngest Background Pipeline & Gemini Structured Itinerary Generation
- [x] **Phase 7**: Trip Details Screen (Hero Cover, Interactive Map & Day-by-Day Timeline)
- [x] **Phase 8**: "Refine with AI" Bottom Sheet & Itinerary Mutation
- [x] **Phase 9**: Profile Screen, Travel Stats & Sentry Observability
- [x] **Phase 10**: End-to-End Integration, Bug Fixes & Polish

---

## Detailed Task Breakdown

### Phase 1: Backend Foundation & Database (Neon + Drizzle)
*Status: Completed ✅*
- [x] Initialize `/server` directory with TypeScript, Node.js, and Express/Hono.
- [x] Configure environment variables in `/server/.env`:
  - `DATABASE_URL` (Neon Postgres connection string)
  - `GEMINI_API_KEY` (Google AI Studio key)
  - `CLERK_SECRET_KEY` & `CLERK_PUBLISHABLE_KEY`
  - `IMAGEKIT_PUBLIC_KEY`, `IMAGEKIT_PRIVATE_KEY`, `IMAGEKIT_URL_ENDPOINT`
  - `SENTRY_DSN`
- [x] Setup Drizzle ORM and define database schemas:
  - `users` table (id, clerk_id, email, name, avatar_url, created_at)
  - `trips` table (id, user_id, destination, start_date, end_date, duration_days, travelers_count, budget_level, travel_pace, interests, total_estimated_cost, cover_image_url, status, created_at)
  - `itinerary_days` table (id, trip_id, day_number, theme_title, date)
  - `activities` table (id, itinerary_day_id, time_slot, title, description, cost, location_name, latitude, longitude, image_url, order_index)
- [x] Generate and apply Drizzle database migrations to Neon (all tables created live in Neon DB).
- [x] Build and verify a `/health` endpoint and database connectivity test script (`status: healthy`, `database: connected`).

---

### Phase 2: Mobile Navigation Shell & Design System
*Status: Completed ✅*
- [x] Install and configure React Navigation:
  - `@react-navigation/native`
  - `@react-navigation/native-stack`
  - `@react-navigation/bottom-tabs`
  - `react-native-screens` & `react-native-safe-area-context`
- [x] Setup app design system (colors, typography, spacing, shadows) matching the mockups (`src/theme/index.ts`).
- [x] Create 4-tab bottom navigation bar (`src/navigation/BottomTabNavigator.tsx`):
  - Home tab (`src/screens/HomeScreen.tsx`)
  - Assistant tab (`src/screens/AssistantScreen.tsx`)
  - Trips tab (`src/screens/TripsScreen.tsx`)
  - Profile tab (`src/screens/ProfileScreen.tsx`)
- [x] Implement reusable UI atoms:
  - Custom `Button` (Primary, Secondary, Pill, Outline, White)
  - Custom `Chip` for interests & filters
  - `Card` container with soft rounded corners and elevation
  - Custom `Badge` for duration, cost, and ratings
- [x] Verify compilation and native pods (`npx tsc --noEmit` passed with 0 errors, `pod install` linked 89 pods).

---

### Phase 3: Clerk Authentication (Google & Apple OAuth)
*Status: Completed ✅*
- [x] Configure pure React Native CLI storage with `@react-native-async-storage/async-storage` (CocoaPods linked).
- [x] Build Auth Screen (`src/screens/AuthScreen.tsx`):
  - App branding, tagline, and Gemini AI value props
  - "Continue with Google" OAuth button
  - "Continue with Apple" OAuth button
- [x] Implement Auth Provider context wrapper (`src/services/authContext.tsx`):
  - Auto session restoration from device storage
  - `signInWithGoogle` and `signInWithApple` triggers
  - `signOut` state management
- [x] Backend user sync integration (`/api/users/sync`):
  - Syncs user profiles into Neon Postgres `users` table upon login
- [x] Protected route gating in `RootNavigator.tsx` (shows Auth screen when logged out, Main app when logged in).

---

### Phase 4: Home Screen & Trips Feed Dashboard
*Status: Completed ✅*
- [x] Build Home Screen header with user greeting ("Hi, [Name] 👋") and avatar.
- [x] Build Hero CTA banner ("Plan your next trip") with "Get started" button.
- [x] Build "Your trips" horizontal scroll card section:
  - Dynamic thumbnail cover photo
  - Duration badge (e.g. "3 Days in Bali")
  - Est. cost badge
  - Tap card to navigate to Trip Details
- [x] Build "Popular destinations" section (Santorini, Kyoto, Bali, Tokyo).
- [x] Build Trips Tab:
  - Vertical list of all user trips with pull-to-refresh & empty state.
- [x] Connect Home Screen & Trips Tab to `/api/trips` backend endpoint with fallback demo data (`src/services/api.ts`).

---

### Phase 5: "Plan a Trip" Questionnaire Modal
*Status: Completed ✅*
- [x] Create Questionnaire Modal matching UI mockup (`src/screens/PlanTripModal.tsx`):
  - "Where to?" destination input with suggestions
  - Duration picker (1d, 2d, 3d, 4d, 5d, 7d)
  - "Budget (per person)" selector: `Budget`, `Comfort`, `Luxury`
  - "Travelers" counter: `1 traveler`, `2 travelers`, etc. with `+` / `-` controls
  - "Interests" multi-select chips: `Adventure`, `Beaches`, `Food & drink`, `Culture`, `Nature`, `Nightlife`, `Shopping`, `History`, `Relaxation`, `Road trips`
  - "Travel pace" selector: `Relaxed`, `Balanced`, `Fast-paced`
- [x] Form validation and error messaging (alerts if destination is empty).
- [x] "Generate My Trip" submit action calling `/api/trips/generate`.
- [x] Loading / Generation Screen (`src/screens/GeneratingTripScreen.tsx`):
  - Rotating AI intelligence steps
  - Status polling until `completed`
  - Auto-navigation to Trip Details.

---

### Phase 6: Inngest Background Pipeline & Gemini Structured Itinerary
*Status: Completed ✅*
- [x] Inngest background handler (`/api/inngest`) configured with Express.
- [x] `trip.generate` background pipeline:
  - Gemini Flash prompt with JSON Schema (days, morning/afternoon/evening, budget, coordinates).
  - High-res cover image optimization with ImageKit.
  - Transactional insert into Neon DB (`trips`, `itinerary_days`, `activities`).
  - Trip status updated to `completed`.
- [x] Mobile status polling endpoint (`/api/trips/:id/status`) for smooth real-time generation.

---

### Phase 7: Trip Details Screen (Hero, Map & Timeline)
*Status: Completed ✅*
- [x] Build Hero Header:
  - Full-width cover image with ImageKit optimization
  - Back button and options menu
  - Destination title (e.g., "3 Days in Bali")
- [x] Build Summary Stats bar:
  - Duration pill (e.g., `3 days`)
  - Travelers pill (e.g., `1 traveler`)
  - Estimated cost pill (e.g., `$152 est. cost`)
- [x] Integrate `react-native-maps`:
  - Centered camera based on destination lat/lng
  - Custom numbered markers for each activity location
- [x] Build Day-by-Day Accordion / Timeline:
  - Day selectors (Day 1, Day 2, Day 3)
  - Time slots: `MORNING`, `AFTERNOON`, `EVENING`
  - Activity cards with title, description, cost tags, and location names.

---

### Phase 8: "Refine with AI" Bottom Sheet Flow
*Status: Completed ✅*
- [x] Add Floating Action Button on Trip Details screen ("Refine with AI").
- [x] Build Refine Bottom Sheet:
  - Quick action suggestion chips (e.g., *"Make it more relaxed"*, *"Add more local food"*, *"Budget friendly"*, *"More outdoor activities"*)
  - Custom text prompt input (*"Ask for changes in plan & budget..."*)
- [x] Implement `trip.refine` Inngest event:
  - Provide current itinerary + user prompt to Gemini Flash
  - Return diff/updated itinerary and update Neon DB
- [x] Update mobile UI reactively to show the refined itinerary.

---

### Phase 9: Profile Screen, Travel Stats & Sentry Observability
*Status: Completed ✅*
- [x] Build Profile Screen:
  - User avatar, name, and email from Clerk
  - Travel stats counters: *Trips planned*, *Countries visited*, *Days away*
  - Account and Preferences navigation items
  - Sign Out button
- [x] Integrate Sentry SDK on React Native client (`src/services/sentry.ts`).
- [x] Integrate Sentry SDK on Backend API (`@sentry/node`).
- [x] Verify error capture and user tracking.

---

### Phase 10: End-to-End Integration, Bug Fixes & Polish
*Status: Completed ✅*
- [x] Run end-to-end user test: Sign In → Plan Trip → Inngest Generation → View Itinerary → Refine Itinerary → View in Trips List → Sign Out.
- [x] Verify offline / network error handling and graceful fallbacks.
- [x] Final UI touch-ups (transitions, micro-interactions, empty states, and loading skeletons).
- [x] Code cleanup, linting, and documentation updates.
