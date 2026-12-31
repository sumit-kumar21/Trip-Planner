import { db } from "./index.js";
import { sql } from "drizzle-orm";

async function testConnection() {
  try {
    console.log("Connecting to Neon Postgres...");
    const result = await db.execute(sql`SELECT NOW() as current_time, current_database() as db_name`);
    console.log("Successfully connected to Neon Postgres!");
    console.log("Database info:", result);
    process.exit(0);
  } catch (error) {
    console.error("Failed to connect to Neon:", error);
    process.exit(1);
  }
}

testConnection();
