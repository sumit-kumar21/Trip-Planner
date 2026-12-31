import React, { useState, useEffect, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Image,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { theme } from "../theme";
import { Badge } from "../components/common/Badge";
import { Calendar, Plus, Compass } from "lucide-react-native";
import { useAuth } from "../services/authContext";
import { getTrips, TripSummary } from "../services/api";

export const TripsScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { user } = useAuth();
  const [trips, setTrips] = useState<TripSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadTrips = useCallback(async () => {
    try {
      const list = await getTrips(user?.clerkId);
      setTrips(list);
    } finally {
      setLoading(false);
    }
  }, [user?.clerkId]);

  useEffect(() => {
    loadTrips();
    const unsubscribe = navigation.addListener("focus", () => {
      loadTrips();
    });
    return unsubscribe;
  }, [loadTrips, navigation]);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadTrips();
    setRefreshing(false);
  };

  return (
    <SafeAreaView edges={["top"]} style={styles.safeArea}>
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>Trips</Text>
          <Text style={styles.headerSubtitle}>
            {trips.length} {trips.length === 1 ? "trip" : "trips"} planned
          </Text>
        </View>
        <TouchableOpacity
          style={styles.addButton}
          onPress={() => navigation.navigate("PlanTripModal")}
        >
          <Plus size={20} color="#FFFFFF" />
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={theme.colors.primary} />
        </View>
      ) : trips.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Compass size={48} color={theme.colors.textMuted} />
          <Text style={styles.emptyTitle}>No trips planned yet</Text>
          <Text style={styles.emptySubtitle}>Start your journey by tapping the + button above.</Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        >
          {trips.map((item) => (
            <TouchableOpacity
              key={item.id}
              activeOpacity={0.9}
              style={styles.card}
              onPress={() =>
                navigation.navigate("TripDetails", {
                  id: item.id,
                  title: `${item.durationDays} Days in ${item.destination}`,
                })
              }
            >
              <Image
                source={{
                  uri:
                    item.coverImageUrl ||
                    "https://images.unsplash.com/photo-1537996194471-e657df975ab4?auto=format&fit=crop&w=800&q=80",
                }}
                style={styles.cardImage}
              />
              <View style={styles.cardOverlay}>
                <Badge
                  label={`${item.durationDays} days`}
                  variant="surface"
                  icon={<Calendar size={12} color={theme.colors.textPrimary} />}
                  style={styles.durationBadge}
                />
                <View>
                  <Text style={styles.cardTitle}>
                    {item.durationDays} Days in {item.destination}
                  </Text>
                  <View style={styles.cardFooter}>
                    <Text style={styles.cardCost}>
                      Est. ${item.budgetBreakdown?.totalPerPerson || item.totalEstimatedCost} / person
                    </Text>
                    <Text style={styles.cardView}>View &gt;</Text>
                  </View>
                </View>
              </View>
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.md,
  },
  headerTitle: {
    ...theme.typography.title1,
    color: theme.colors.textPrimary,
  },
  headerSubtitle: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
    marginTop: 2,
  },
  addButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: theme.colors.primary,
    alignItems: "center",
    justifyContent: "center",
    ...theme.shadows.sm,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  emptyContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 32,
  },
  emptyTitle: {
    ...theme.typography.title2,
    color: theme.colors.textPrimary,
    marginTop: 16,
  },
  emptySubtitle: {
    ...theme.typography.body,
    color: theme.colors.textSecondary,
    textAlign: "center",
    marginTop: 6,
  },
  content: {
    paddingHorizontal: theme.spacing.lg,
    paddingBottom: 40,
  },
  card: {
    height: 190,
    borderRadius: theme.borderRadius.xl,
    overflow: "hidden",
    marginBottom: theme.spacing.lg,
    ...theme.shadows.md,
  },
  cardImage: {
    width: "100%",
    height: "100%",
  },
  cardOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(0, 0, 0, 0.4)",
    padding: theme.spacing.lg,
    justifyContent: "space-between",
  },
  durationBadge: {
    alignSelf: "flex-end",
  },
  cardTitle: {
    ...theme.typography.title1,
    color: "#FFFFFF",
    marginBottom: 6,
  },
  cardFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  cardCost: {
    ...theme.typography.bodyMedium,
    color: "rgba(255, 255, 255, 0.9)",
  },
  cardView: {
    ...theme.typography.caption,
    color: "#FFFFFF",
    fontWeight: "700",
  },
});
