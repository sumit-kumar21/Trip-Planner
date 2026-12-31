"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const index_js_1 = require("./index.js");
const drizzle_orm_1 = require("drizzle-orm");
async function migrate() {
    console.log("⚡ Checking and creating tables in Neon Postgres...");
    await index_js_1.db.execute((0, drizzle_orm_1.sql) `
    CREATE TABLE IF NOT EXISTS users (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      clerk_id VARCHAR(255) NOT NULL UNIQUE,
      email VARCHAR(255),
      name VARCHAR(255),
      avatar_url TEXT,
      created_at TIMESTAMP DEFAULT NOW() NOT NULL,
      updated_at TIMESTAMP DEFAULT NOW() NOT NULL
    );
  `);
    console.log("✅ users table ready");
    await index_js_1.db.execute((0, drizzle_orm_1.sql) `
    CREATE TABLE IF NOT EXISTS trips (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID REFERENCES users(id) ON DELETE CASCADE,
      clerk_id VARCHAR(255),
      destination TEXT NOT NULL,
      start_date TEXT,
      end_date TEXT,
      duration_days INTEGER NOT NULL DEFAULT 1,
      travelers_count INTEGER NOT NULL DEFAULT 1,
      budget_level VARCHAR(50) NOT NULL DEFAULT 'Comfort',
      travel_pace VARCHAR(50) NOT NULL DEFAULT 'Balanced',
      interests TEXT[],
      total_estimated_cost INTEGER DEFAULT 0,
      currency VARCHAR(10) DEFAULT 'USD',
      cover_image_url TEXT,
      status VARCHAR(50) NOT NULL DEFAULT 'generating',
      error_message TEXT,
      created_at TIMESTAMP DEFAULT NOW() NOT NULL,
      updated_at TIMESTAMP DEFAULT NOW() NOT NULL
    );
  `);
    await index_js_1.db.execute((0, drizzle_orm_1.sql) `
    ALTER TABLE trips
    ADD COLUMN IF NOT EXISTS budget_breakdown JSONB,
    ADD COLUMN IF NOT EXISTS accommodations JSONB;
  `);
    console.log("✅ trips table ready");
    await index_js_1.db.execute((0, drizzle_orm_1.sql) `
    CREATE TABLE IF NOT EXISTS itinerary_days (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      trip_id UUID REFERENCES trips(id) ON DELETE CASCADE NOT NULL,
      day_number INTEGER NOT NULL,
      theme_title TEXT NOT NULL,
      date TEXT,
      created_at TIMESTAMP DEFAULT NOW() NOT NULL
    );
  `);
    console.log("✅ itinerary_days table ready");
    await index_js_1.db.execute((0, drizzle_orm_1.sql) `
    CREATE TABLE IF NOT EXISTS activities (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      itinerary_day_id UUID REFERENCES itinerary_days(id) ON DELETE CASCADE NOT NULL,
      time_slot VARCHAR(50) NOT NULL,
      title TEXT NOT NULL,
      description TEXT,
      cost INTEGER DEFAULT 0,
      location_name TEXT,
      latitude NUMERIC,
      longitude NUMERIC,
      image_url TEXT,
      order_index INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMP DEFAULT NOW() NOT NULL
    );
  `);
    console.log("✅ activities table ready");
    await index_js_1.db.execute((0, drizzle_orm_1.sql) `
    CREATE TABLE IF NOT EXISTS assistant_messages (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID REFERENCES users(id) ON DELETE CASCADE,
      clerk_id VARCHAR(255) NOT NULL,
      sender VARCHAR(20) NOT NULL,
      text TEXT NOT NULL,
      created_at TIMESTAMP DEFAULT NOW() NOT NULL
    );
  `);
    await index_js_1.db.execute((0, drizzle_orm_1.sql) `
    CREATE INDEX IF NOT EXISTS idx_assistant_messages_clerk_created
    ON assistant_messages (clerk_id, created_at);
  `);
    console.log("✅ assistant_messages table ready");
    console.log("🎉 All tables synchronized with Neon Postgres!");
}
migrate()
    .then(() => process.exit(0))
    .catch((err) => {
    console.error("❌ Migration failed:", err);
    process.exit(1);
});
