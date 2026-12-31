import React, { useState, useEffect, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Image,
  TouchableOpacity,
  Dimensions,
  RefreshControl,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { theme } from "../theme";
import { Button } from "../components/common/Button";
import { Badge } from "../components/common/Badge";
import { Sparkles, Star, Calendar, ArrowRight, MapPin, Bot, ChevronRight, Wallet } from "lucide-react-native";
import Svg, { Defs, LinearGradient, Stop, Rect } from "react-native-svg";
import { useAuth } from "../services/authContext";
import { getTrips, TripSummary } from "../services/api";

const { width } = Dimensions.get("window");
const TRIP_CARD_WIDTH = width - theme.spacing.lg * 2;
const TRIP_CARD_IMAGE_HEIGHT = 205;
const DEST_CARD_WIDTH = width * 0.41;
const DEST_CARD_HEIGHT = 196;
const FALLBACK_TRIP_IMAGE =
  "https://images.unsplash.com/photo-1537996194471-e657df975ab4?auto=format&fit=crop&w=800&q=80";

export const HomeScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { user } = useAuth();
  const [trips, setTrips] = useState<TripSummary[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [failedTripImages, setFailedTripImages] = useState<Record<string, boolean>>({});

  const loadTrips = useCallback(async () => {
    const list = await getTrips(user?.clerkId);
    setFailedTripImages({});
    setTrips(list);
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

  const popularDestinations = [
    {
      id: "1",
      name: "Santorini",
      country: "Greece",
      rating: "4.9",
      image: "https://images.unsplash.com/photo-1570077188670-e3a8d69ac5ff?auto=format&fit=crop&w=600&q=80",
    },
    {
      id: "2",
      name: "Kyoto",
      country: "Japan",
      rating: "4.8",
      image: "https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?auto=format&fit=crop&w=600&q=80",
    },
    {
      id: "3",
      name: "Bali",
      country: "Indonesia",
      rating: "4.7",
      image: "https://images.unsplash.com/photo-1537996194471-e657df975ab4?auto=format&fit=crop&w=600&q=80",
    },
    {
      id: "4",
      name: "Tokyo",
      country: "Japan",
      rating: "4.9",
      image: "https://images.unsplash.com/photo-1503899036084-c55cdd92da26?auto=format&fit=crop&w=600&q=80",
    },
  ];

  const curatedGuides = [
    {
      id: "guide-1",
      title: "Kyoto Autumn Highlights",
      subtitle: "Ancient temples, bamboo groves & matcha tea masters",
      days: 4,
      cost: 180,
      destination: "Kyoto, Japan",
      rating: "4.9",
      image: "https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?auto=format&fit=crop&w=800&q=80",
    },
    {
      id: "guide-2",
      title: "Santorini Sunset & Wine Tour",
      subtitle: "Cliffside Oia whitewashed villas & volcanic vineyards",
      days: 3,
      cost: 210,
      destination: "Santorini, Greece",
      rating: "4.8",
      image: "https://images.unsplash.com/photo-1570077188670-e3a8d69ac5ff?auto=format&fit=crop&w=800&q=80",
    },
    {
      id: "guide-3",
      title: "Tokyo Modern & Neon Discovery",
      subtitle: "Shibuya crossing, Akihabara tech & Michelin ramen",
      days: 5,
      cost: 250,
      destination: "Tokyo, Japan",
      rating: "5.0",
      image: "https://images.unsplash.com/photo-1503899036084-c55cdd92da26?auto=format&fit=crop&w=800&q=80",
    },
  ];

  return (
    <SafeAreaView edges={["top"]} style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        {/* Header Greeting */}
        <View style={styles.header}>
          <View>
            <Text style={styles.greetingTitle}>
              {user?.name ? `Hi, ${user.name.split(" ")[0]} 👋` : "Hi, Traveler 👋"}
            </Text>
            <Text style={styles.greetingSubtitle}>Where do you want to explore next?</Text>
          </View>
          <TouchableOpacity
            style={styles.avatarButton}
            onPress={() => navigation.navigate("Profile")}
          >
            <View style={styles.avatarFallback}>
              <Text style={styles.avatarText}>{user?.name?.charAt(0) || "T"}</Text>
            </View>
          </TouchableOpacity>
        </View>

        {/* Hero Banner: Plan your next trip */}
        <View style={styles.heroBanner}>
          <View style={styles.heroContent}>
            <View style={styles.heroBadge}>
              <Sparkles size={14} color="#FFFFFF" />
              <Text style={styles.heroBadgeText}>AI Trip Planner</Text>
            </View>
            <Text style={styles.heroTitle}>Plan your next trip</Text>
            <Text style={styles.heroSubtitle}>
              Tell us where and when — we'll build the itinerary.
            </Text>
            <Button
              title="Get started"
              variant="white"
              size="sm"
              style={styles.heroButton}
              onPress={() => navigation.navigate("PlanTripModal")}
              icon={<ArrowRight size={16} color={theme.colors.primary} />}
            />
          </View>
          <View style={styles.heroIllustrationContainer}>
            <View style={styles.globePlaceholder}>
              <Text style={styles.globeEmoji}>🌍</Text>
            </View>
          </View>
        </View>

        {/* Section: Your Trips */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Your trips</Text>
          <TouchableOpacity
            style={styles.seeAllButton}
            onPress={() => navigation.navigate("Trips")}
          >
            <Text style={styles.seeAllText}>See all</Text>
            <ChevronRight size={15} color={theme.colors.primary} />
          </TouchableOpacity>
        </View>

        {/* Horizontal Scroll of User Trips */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tripsHorizontalScroll}
          decelerationRate="fast"
          snapToInterval={width - theme.spacing.lg * 2 + theme.spacing.md}
          snapToAlignment="start"
        >
          {trips.map((item) => {
            const shortDestination = item.destination.split(",")[0].trim();
            return (
              <TouchableOpacity
                key={item.id}
                activeOpacity={0.92}
                style={styles.tripCard}
                onPress={() =>
                  navigation.navigate("TripDetails", {
                    id: item.id,
                    title: `${item.durationDays} Days in ${shortDestination}`,
                  })
                }
              >
                <View style={styles.tripCardImageContainer}>
                  <Image
                    source={{
                      uri:
                        !failedTripImages[item.id] && item.coverImageUrl
                          ? item.coverImageUrl
                          : FALLBACK_TRIP_IMAGE,
                    }}
                    style={styles.tripCardImage}
                    onError={() =>
                      setFailedTripImages((prev) => ({ ...prev, [item.id]: true }))
                    }
                  />
                  <Svg
                    style={StyleSheet.absoluteFill}
                    width={TRIP_CARD_WIDTH}
                    height={TRIP_CARD_IMAGE_HEIGHT}
                  >
                    <Defs>
                      <LinearGradient id={`tripGrad-${item.id}`} x1="0" y1="0" x2="0" y2="1">
                        <Stop offset="0" stopColor="#000000" stopOpacity="0.05" />
                        <Stop offset="0.45" stopColor="#000000" stopOpacity="0.15" />
                        <Stop offset="1" stopColor="#000000" stopOpacity="0.72" />
                      </LinearGradient>
                    </Defs>
                    <Rect
                      width={TRIP_CARD_WIDTH}
                      height={TRIP_CARD_IMAGE_HEIGHT}
                      fill={`url(#tripGrad-${item.id})`}
                    />
                  </Svg>

                  <View style={styles.tripCardImageOverlay}>
                    <View style={styles.tripCardDurationBadge}>
                      <Calendar size={12} color="#FFFFFF" />
                      <Text style={styles.tripCardDurationText}>{item.durationDays} days</Text>
                    </View>

                    <View style={styles.tripCardBottom}>
                      <Text style={styles.tripCardTitle} numberOfLines={1}>
                        {item.durationDays} Days in {shortDestination}
                      </Text>
                      <View style={styles.tripCardLocationRow}>
                        <MapPin size={13} color="rgba(255, 255, 255, 0.9)" />
                        <Text style={styles.tripCardLocationText} numberOfLines={1}>
                          {shortDestination}
                        </Text>
                      </View>
                    </View>
                  </View>
                </View>

                <View style={styles.tripCardFooter}>
                  <View style={styles.tripCardCostRow}>
                    <Wallet size={16} color={theme.colors.textSecondary} />
                    <Text style={styles.tripCardCost}>
                      Est. ${item.budgetBreakdown?.totalPerPerson || item.totalEstimatedCost} / person
                    </Text>
                  </View>
                  <View style={styles.tripCardViewRow}>
                    <Text style={styles.tripCardView}>View</Text>
                    <ChevronRight size={15} color={theme.colors.primary} />
                  </View>
                </View>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Section: Popular Destinations */}
        <View style={[styles.sectionHeader, { marginTop: theme.spacing.xl }]}>
          <Text style={styles.sectionTitle}>Popular destinations</Text>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.destinationsScrollWrapper}
          contentContainerStyle={styles.destinationsScroll}
        >
          {popularDestinations.map((item) => (
            <TouchableOpacity
              key={item.id}
              activeOpacity={0.88}
              style={styles.destinationCard}
              onPress={() => navigation.navigate("PlanTripModal", { destination: item.name })}
            >
              <Image source={{ uri: item.image }} style={styles.destinationImage} />
              <Svg
                style={StyleSheet.absoluteFill}
                width={DEST_CARD_WIDTH}
                height={DEST_CARD_HEIGHT}
              >
                <Defs>
                  <LinearGradient id={`destGrad-${item.id}`} x1="0" y1="0" x2="0" y2="1">
                    <Stop offset="0" stopColor="#000000" stopOpacity="0" />
                    <Stop offset="0.45" stopColor="#000000" stopOpacity="0.1" />
                    <Stop offset="1" stopColor="#000000" stopOpacity="0.72" />
                  </LinearGradient>
                </Defs>
                <Rect
                  width={DEST_CARD_WIDTH}
                  height={DEST_CARD_HEIGHT}
                  fill={`url(#destGrad-${item.id})`}
                />
              </Svg>
              <View style={styles.destinationRatingBadge}>
                <Star size={12} color={theme.colors.starYellow} fill={theme.colors.starYellow} />
                <Text style={styles.destinationRatingText}>{item.rating}</Text>
              </View>
              <View style={styles.destinationInfo}>
                <Text style={styles.destinationName} numberOfLines={1}>
                  {item.name}
                </Text>
                <Text style={styles.destinationCountry} numberOfLines={1}>
                  {item.country}
                </Text>
              </View>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {/* Section: Curated Guides & Itineraries */}
        <View style={[styles.sectionHeader, { marginTop: theme.spacing.xl }]}>
          <Text style={styles.sectionTitle}>Featured itineraries</Text>
        </View>

        <View style={styles.curatedList}>
          {curatedGuides.map((guide) => (
            <TouchableOpacity
              key={guide.id}
              activeOpacity={0.9}
              style={styles.guideCard}
              onPress={() =>
                navigation.navigate("PlanTripModal", {
                  destination: guide.destination,
                })
              }
            >
              <Image source={{ uri: guide.image }} style={styles.guideImage} />
              <View style={styles.guideRatingBadge}>
                <Star size={12} color={theme.colors.starYellow} fill={theme.colors.starYellow} />
                <Text style={styles.guideRatingText}>{guide.rating}</Text>
              </View>
              <View style={styles.guideContent}>
                <Text style={styles.guideTitle}>{guide.title}</Text>
                <Text style={styles.guideSubtitle} numberOfLines={2}>
                  {guide.subtitle}
                </Text>
                <View style={styles.guideFooter}>
                  <View style={styles.guideBadgeRow}>
                    <Badge
                      label={`${guide.days} days`}
                      variant="surface"
                      icon={<Calendar size={11} color={theme.colors.textSecondary} />}
                      style={{ marginRight: 6 }}
                    />
                    <Text style={styles.guideCost}>From ${guide.cost}/day</Text>
                  </View>
                  <View style={styles.guideActionBtn}>
                    <Text style={styles.guideActionText}>Plan this</Text>
                    <ChevronRight size={14} color={theme.colors.primary} />
                  </View>
                </View>
              </View>
            </TouchableOpacity>
          ))}
        </View>

        {/* AI Travel Companion Prompt Card */}
        <TouchableOpacity
          activeOpacity={0.9}
          style={styles.assistantPromoCard}
          onPress={() => navigation.navigate("Assistant")}
        >
          <View style={styles.assistantPromoIconContainer}>
            <Bot size={22} color="#FFFFFF" />
          </View>
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={styles.assistantPromoTitle}>Got questions about your trip?</Text>
            <Text style={styles.assistantPromoSubtitle}>
              Ask packing tips, best seasons, visa info, or local customs.
            </Text>
          </View>
          <ChevronRight size={18} color={theme.colors.primary} />
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  scrollContent: {
    paddingHorizontal: theme.spacing.lg,
    paddingBottom: 110,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: theme.spacing.md,
  },
  greetingTitle: {
    ...theme.typography.heroTitle,
    color: theme.colors.textPrimary,
  },
  greetingSubtitle: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
    marginTop: 2,
  },
  avatarButton: {
    ...theme.shadows.sm,
  },
  avatarFallback: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: theme.colors.primaryLight,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderColor: theme.colors.primary,
  },
  avatarText: {
    ...theme.typography.title3,
    color: theme.colors.primary,
  },
  heroBanner: {
    backgroundColor: theme.colors.primary,
    borderRadius: theme.borderRadius.xl,
    padding: theme.spacing.lg,
    marginTop: theme.spacing.sm,
    flexDirection: "row",
    overflow: "hidden",
    position: "relative",
    ...theme.shadows.md,
  },
  heroContent: {
    flex: 1,
    zIndex: 2,
  },
  heroBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(255, 255, 255, 0.2)",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: theme.borderRadius.full,
    alignSelf: "flex-start",
    marginBottom: theme.spacing.sm,
  },
  heroBadgeText: {
    ...theme.typography.micro,
    color: "#FFFFFF",
    marginLeft: 6,
  },
  heroTitle: {
    ...theme.typography.title1,
    color: "#FFFFFF",
    marginBottom: 4,
  },
  heroSubtitle: {
    ...theme.typography.caption,
    color: "rgba(255, 255, 255, 0.9)",
    marginBottom: theme.spacing.md,
    lineHeight: 18,
  },
  heroButton: {
    alignSelf: "flex-start",
  },
  heroIllustrationContainer: {
    position: "absolute",
    right: -10,
    bottom: -10,
    width: 120,
    height: 120,
    justifyContent: "center",
    alignItems: "center",
  },
  globePlaceholder: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: "rgba(255, 255, 255, 0.15)",
    alignItems: "center",
    justifyContent: "center",
  },
  globeEmoji: {
    fontSize: 54,
  },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: theme.spacing.xl,
    marginBottom: theme.spacing.md,
  },
  sectionTitle: {
    ...theme.typography.title2,
    color: theme.colors.textPrimary,
  },
  seeAllButton: {
    flexDirection: "row",
    alignItems: "center",
  },
  seeAllText: {
    ...theme.typography.bodyMedium,
    color: theme.colors.primary,
    fontWeight: "600",
    marginRight: 2,
  },
  tripsHorizontalScroll: {
    paddingRight: theme.spacing.lg,
    paddingBottom: 6,
  },
  tripCard: {
    width: width - theme.spacing.lg * 2,
    borderRadius: 20,
    backgroundColor: theme.colors.surface,
    marginRight: theme.spacing.md,
    borderWidth: 1,
    borderColor: theme.colors.borderLight,
    ...theme.shadows.md,
  },
  tripCardImageContainer: {
    width: "100%",
    height: 205,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    overflow: "hidden",
    backgroundColor: theme.colors.surfaceSecondary,
    position: "relative",
  },
  tripCardImage: {
    width: "100%",
    height: "100%",
  },
  tripCardImageOverlay: {
    ...StyleSheet.absoluteFill,
    padding: theme.spacing.lg,
    justifyContent: "space-between",
  },
  tripCardDurationBadge: {
    alignSelf: "flex-end",
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(15, 23, 42, 0.58)",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: theme.borderRadius.full,
  },
  tripCardDurationText: {
    ...theme.typography.caption,
    color: "#FFFFFF",
    fontWeight: "600",
    marginLeft: 5,
  },
  tripCardBottom: {},
  tripCardTitle: {
    fontSize: 21,
    fontWeight: "700",
    lineHeight: 26,
    color: "#FFFFFF",
    marginBottom: 4,
  },
  tripCardLocationRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  tripCardLocationText: {
    fontSize: 13,
    fontWeight: "500",
    color: "rgba(255, 255, 255, 0.92)",
    marginLeft: 4,
  },
  tripCardFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: 14,
    backgroundColor: theme.colors.surface,
    borderBottomLeftRadius: 20,
    borderBottomRightRadius: 20,
  },
  tripCardCostRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  tripCardCost: {
    ...theme.typography.bodyMedium,
    color: theme.colors.textSecondary,
    marginLeft: 8,
  },
  tripCardViewRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  tripCardView: {
    ...theme.typography.bodyMedium,
    color: theme.colors.primary,
    fontWeight: "600",
    marginRight: 2,
  },
  destinationsScrollWrapper: {
    marginHorizontal: -theme.spacing.lg,
  },
  destinationsScroll: {
    paddingHorizontal: theme.spacing.lg,
  },
  destinationCard: {
    width: width * 0.41,
    height: 196,
    borderRadius: 18,
    marginRight: 12,
    overflow: "hidden",
    backgroundColor: theme.colors.surfaceSecondary,
    position: "relative",
    ...theme.shadows.sm,
  },
  destinationImage: {
    width: "100%",
    height: "100%",
  },
  destinationRatingBadge: {
    position: "absolute",
    top: 10,
    right: 10,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(15, 23, 42, 0.65)",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: theme.borderRadius.full,
  },
  destinationRatingText: {
    ...theme.typography.micro,
    color: "#FFFFFF",
    marginLeft: 4,
  },
  destinationInfo: {
    position: "absolute",
    bottom: 12,
    left: 12,
    right: 12,
  },
  destinationName: {
    fontSize: 17,
    fontWeight: "700",
    lineHeight: 22,
    color: "#FFFFFF",
  },
  destinationCountry: {
    fontSize: 13,
    fontWeight: "400",
    lineHeight: 17,
    color: "rgba(255, 255, 255, 0.9)",
    marginTop: 1,
  },
  curatedList: {
    marginTop: theme.spacing.xs,
  },
  guideCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.borderRadius.xl,
    marginBottom: theme.spacing.md,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: theme.colors.border,
    ...theme.shadows.sm,
  },
  guideImage: {
    width: "100%",
    height: 140,
  },
  guideRatingBadge: {
    position: "absolute",
    top: 10,
    right: 10,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(15, 23, 42, 0.75)",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: theme.borderRadius.full,
  },
  guideRatingText: {
    ...theme.typography.micro,
    color: "#FFFFFF",
    marginLeft: 4,
  },
  guideContent: {
    padding: theme.spacing.md,
  },
  guideTitle: {
    ...theme.typography.title3,
    color: theme.colors.textPrimary,
    marginBottom: 4,
  },
  guideSubtitle: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
    lineHeight: 18,
    marginBottom: theme.spacing.sm,
  },
  guideFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: theme.colors.borderLight,
  },
  guideBadgeRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  guideCost: {
    ...theme.typography.micro,
    color: theme.colors.textSecondary,
    fontWeight: "600",
    marginLeft: 4,
  },
  guideActionBtn: {
    flexDirection: "row",
    alignItems: "center",
  },
  guideActionText: {
    ...theme.typography.caption,
    color: theme.colors.primary,
    fontWeight: "700",
    marginRight: 2,
  },
  assistantPromoCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: theme.colors.primaryLight,
    borderRadius: theme.borderRadius.xl,
    padding: theme.spacing.md,
    marginTop: theme.spacing.md,
    borderWidth: 1,
    borderColor: theme.colors.primaryBorder,
  },
  assistantPromoIconContainer: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: theme.colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  assistantPromoTitle: {
    ...theme.typography.title3,
    fontSize: 15,
    color: theme.colors.textPrimary,
    marginBottom: 2,
  },
  assistantPromoSubtitle: {
    ...theme.typography.micro,
    color: theme.colors.textSecondary,
    lineHeight: 16,
  },
});
