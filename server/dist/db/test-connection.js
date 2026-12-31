"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const index_js_1 = require("./index.js");
const drizzle_orm_1 = require("drizzle-orm");
async function testConnection() {
    try {
        console.log("Connecting to Neon Postgres...");
        const result = await index_js_1.db.execute((0, drizzle_orm_1.sql) `SELECT NOW() as current_time, current_database() as db_name`);
        console.log("Successfully connected to Neon Postgres!");
        console.log("Database info:", result);
        process.exit(0);
    }
    catch (error) {
        console.error("Failed to connect to Neon:", error);
        process.exit(1);
    }
}
testConnection();
