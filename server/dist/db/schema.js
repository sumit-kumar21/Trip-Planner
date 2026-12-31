"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.activitiesRelations = exports.itineraryDaysRelations = exports.tripsRelations = exports.assistantMessagesRelations = exports.usersRelations = exports.assistantMessages = exports.activities = exports.itineraryDays = exports.trips = exports.users = void 0;
const pg_core_1 = require("drizzle-orm/pg-core");
const drizzle_orm_1 = require("drizzle-orm");
exports.users = (0, pg_core_1.pgTable)("users", {
    id: (0, pg_core_1.uuid)("id").defaultRandom().primaryKey(),
    clerkId: (0, pg_core_1.varchar)("clerk_id", { length: 255 }).notNull().unique(),
    email: (0, pg_core_1.varchar)("email", { length: 255 }),
    name: (0, pg_core_1.varchar)("name", { length: 255 }),
    avatarUrl: (0, pg_core_1.text)("avatar_url"),
    createdAt: (0, pg_core_1.timestamp)("created_at").defaultNow().notNull(),
    updatedAt: (0, pg_core_1.timestamp)("updated_at").defaultNow().notNull(),
});
exports.trips = (0, pg_core_1.pgTable)("trips", {
    id: (0, pg_core_1.uuid)("id").defaultRandom().primaryKey(),
    userId: (0, pg_core_1.uuid)("user_id").references(() => exports.users.id, { onDelete: "cascade" }),
    clerkId: (0, pg_core_1.varchar)("clerk_id", { length: 255 }),
    destination: (0, pg_core_1.text)("destination").notNull(),
    startDate: (0, pg_core_1.text)("start_date"),
    endDate: (0, pg_core_1.text)("end_date"),
    durationDays: (0, pg_core_1.integer)("duration_days").notNull().default(1),
    travelersCount: (0, pg_core_1.integer)("travelers_count").notNull().default(1),
    budgetLevel: (0, pg_core_1.varchar)("budget_level", { length: 50 }).notNull().default("Comfort"),
    travelPace: (0, pg_core_1.varchar)("travel_pace", { length: 50 }).notNull().default("Balanced"),
    interests: (0, pg_core_1.text)("interests").array(),
    totalEstimatedCost: (0, pg_core_1.integer)("total_estimated_cost").default(0),
    currency: (0, pg_core_1.varchar)("currency", { length: 10 }).default("USD"),
    budgetBreakdown: (0, pg_core_1.jsonb)("budget_breakdown").$type(),
    accommodations: (0, pg_core_1.jsonb)("accommodations").$type(),
    coverImageUrl: (0, pg_core_1.text)("cover_image_url"),
    status: (0, pg_core_1.varchar)("status", { length: 50 }).notNull().default("generating"),
    errorMessage: (0, pg_core_1.text)("error_message"),
    createdAt: (0, pg_core_1.timestamp)("created_at").defaultNow().notNull(),
    updatedAt: (0, pg_core_1.timestamp)("updated_at").defaultNow().notNull(),
});
exports.itineraryDays = (0, pg_core_1.pgTable)("itinerary_days", {
    id: (0, pg_core_1.uuid)("id").defaultRandom().primaryKey(),
    tripId: (0, pg_core_1.uuid)("trip_id").references(() => exports.trips.id, { onDelete: "cascade" }).notNull(),
    dayNumber: (0, pg_core_1.integer)("day_number").notNull(),
    themeTitle: (0, pg_core_1.text)("theme_title").notNull(),
    date: (0, pg_core_1.text)("date"),
    createdAt: (0, pg_core_1.timestamp)("created_at").defaultNow().notNull(),
});
exports.activities = (0, pg_core_1.pgTable)("activities", {
    id: (0, pg_core_1.uuid)("id").defaultRandom().primaryKey(),
    itineraryDayId: (0, pg_core_1.uuid)("itinerary_day_id").references(() => exports.itineraryDays.id, { onDelete: "cascade" }).notNull(),
    timeSlot: (0, pg_core_1.varchar)("time_slot", { length: 50 }).notNull(), // morning, afternoon, evening
    title: (0, pg_core_1.text)("title").notNull(),
    description: (0, pg_core_1.text)("description"),
    cost: (0, pg_core_1.integer)("cost").default(0),
    locationName: (0, pg_core_1.text)("location_name"),
    latitude: (0, pg_core_1.numeric)("latitude"),
    longitude: (0, pg_core_1.numeric)("longitude"),
    imageUrl: (0, pg_core_1.text)("image_url"),
    orderIndex: (0, pg_core_1.integer)("order_index").notNull().default(0),
    createdAt: (0, pg_core_1.timestamp)("created_at").defaultNow().notNull(),
});
exports.assistantMessages = (0, pg_core_1.pgTable)("assistant_messages", {
    id: (0, pg_core_1.uuid)("id").defaultRandom().primaryKey(),
    userId: (0, pg_core_1.uuid)("user_id").references(() => exports.users.id, { onDelete: "cascade" }),
    clerkId: (0, pg_core_1.varchar)("clerk_id", { length: 255 }).notNull(),
    sender: (0, pg_core_1.varchar)("sender", { length: 20 }).notNull(), // user | ai
    text: (0, pg_core_1.text)("text").notNull(),
    createdAt: (0, pg_core_1.timestamp)("created_at").defaultNow().notNull(),
});
// Relations
exports.usersRelations = (0, drizzle_orm_1.relations)(exports.users, ({ many }) => ({
    trips: many(exports.trips),
    assistantMessages: many(exports.assistantMessages),
}));
exports.assistantMessagesRelations = (0, drizzle_orm_1.relations)(exports.assistantMessages, ({ one }) => ({
    user: one(exports.users, {
        fields: [exports.assistantMessages.userId],
        references: [exports.users.id],
    }),
}));
exports.tripsRelations = (0, drizzle_orm_1.relations)(exports.trips, ({ one, many }) => ({
    user: one(exports.users, {
        fields: [exports.trips.userId],
        references: [exports.users.id],
    }),
    days: many(exports.itineraryDays),
}));
exports.itineraryDaysRelations = (0, drizzle_orm_1.relations)(exports.itineraryDays, ({ one, many }) => ({
    trip: one(exports.trips, {
        fields: [exports.itineraryDays.tripId],
        references: [exports.trips.id],
    }),
    activities: many(exports.activities),
}));
exports.activitiesRelations = (0, drizzle_orm_1.relations)(exports.activities, ({ one }) => ({
    day: one(exports.itineraryDays, {
        fields: [exports.activities.itineraryDayId],
        references: [exports.itineraryDays.id],
    }),
}));
