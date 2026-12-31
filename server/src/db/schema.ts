import { pgTable, uuid, varchar, text, integer, timestamp, numeric, jsonb } from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";

export interface BudgetBreakdownItem {
  category: string;
  description: string;
  amount: number;
}

export interface BudgetBreakdown {
  totalPerPerson: number;
  items: BudgetBreakdownItem[];
}

export interface AccommodationRecommendation {
  name: string;
  pricePerNight: number;
  description: string;
}

export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  clerkId: varchar("clerk_id", { length: 255 }).notNull().unique(),
  email: varchar("email", { length: 255 }),
  name: varchar("name", { length: 255 }),
  avatarUrl: text("avatar_url"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const trips = pgTable("trips", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
  clerkId: varchar("clerk_id", { length: 255 }),
  destination: text("destination").notNull(),
  startDate: text("start_date"),
  endDate: text("end_date"),
  durationDays: integer("duration_days").notNull().default(1),
  travelersCount: integer("travelers_count").notNull().default(1),
  budgetLevel: varchar("budget_level", { length: 50 }).notNull().default("Comfort"),
  travelPace: varchar("travel_pace", { length: 50 }).notNull().default("Balanced"),
  interests: text("interests").array(),
  totalEstimatedCost: integer("total_estimated_cost").default(0),
  currency: varchar("currency", { length: 10 }).default("USD"),
  budgetBreakdown: jsonb("budget_breakdown").$type<BudgetBreakdown>(),
  accommodations: jsonb("accommodations").$type<AccommodationRecommendation[]>(),
  coverImageUrl: text("cover_image_url"),
  status: varchar("status", { length: 50 }).notNull().default("generating"),
  errorMessage: text("error_message"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const itineraryDays = pgTable("itinerary_days", {
  id: uuid("id").defaultRandom().primaryKey(),
  tripId: uuid("trip_id").references(() => trips.id, { onDelete: "cascade" }).notNull(),
  dayNumber: integer("day_number").notNull(),
  themeTitle: text("theme_title").notNull(),
  date: text("date"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const activities = pgTable("activities", {
  id: uuid("id").defaultRandom().primaryKey(),
  itineraryDayId: uuid("itinerary_day_id").references(() => itineraryDays.id, { onDelete: "cascade" }).notNull(),
  timeSlot: varchar("time_slot", { length: 50 }).notNull(), // morning, afternoon, evening
  title: text("title").notNull(),
  description: text("description"),
  cost: integer("cost").default(0),
  locationName: text("location_name"),
  latitude: numeric("latitude"),
  longitude: numeric("longitude"),
  imageUrl: text("image_url"),
  orderIndex: integer("order_index").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const assistantMessages = pgTable("assistant_messages", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
  clerkId: varchar("clerk_id", { length: 255 }).notNull(),
  sender: varchar("sender", { length: 20 }).notNull(), // user | ai
  text: text("text").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// Relations
export const usersRelations = relations(users, ({ many }) => ({
  trips: many(trips),
  assistantMessages: many(assistantMessages),
}));

export const assistantMessagesRelations = relations(assistantMessages, ({ one }) => ({
  user: one(users, {
    fields: [assistantMessages.userId],
    references: [users.id],
  }),
}));

export const tripsRelations = relations(trips, ({ one, many }) => ({
  user: one(users, {
    fields: [trips.userId],
    references: [users.id],
  }),
  days: many(itineraryDays),
}));

export const itineraryDaysRelations = relations(itineraryDays, ({ one, many }) => ({
  trip: one(trips, {
    fields: [itineraryDays.tripId],
    references: [trips.id],
  }),
  activities: many(activities),
}));

export const activitiesRelations = relations(activities, ({ one }) => ({
  day: one(itineraryDays, {
    fields: [activities.itineraryDayId],
    references: [itineraryDays.id],
  }),
}));
