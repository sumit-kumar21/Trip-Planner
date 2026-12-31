import React, { useState, useEffect, useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Image,
  Dimensions,
  ActivityIndicator,
  Modal,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  Alert,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { theme } from "../theme";
import {
  ChevronLeft,
  Trash2,
  Camera,
  Calendar,
  Users,
  Wallet,
  Sparkles,
  MapPin,
  ChevronDown,
  ChevronUp,
  X,
  Send,
  Bot,
  Navigation,
  Plus,
  Minus,
  Maximize2,
  Image as ImageIcon,
  RotateCcw,
} from "lucide-react-native";
import { launchImageLibrary } from "react-native-image-picker";
import Svg, { Defs, LinearGradient, Stop, Rect, Path } from "react-native-svg";
import MapView, { Marker, Polyline, Region } from "react-native-maps";
import {
  getTripById,
  deleteTrip,
  updateTripCover,
  resetTripCover,
  FullTripDetails,
  ItineraryDayItem,
} from "../services/api";
import { logger } from "../services/sentry";

const { width } = Dimensions.get("window");
const HERO_HEIGHT = 310;
const CURVE_HEIGHT = 28;
const FALLBACK_HERO_IMAGE =
  "https://images.unsplash.com/photo-1537996194471-e657df975ab4?auto=format&fit=crop&w=1200&q=80";

function haversineDistanceKm(
  a: { latitude: number; longitude: number },
  b: { latitude: number; longitude: number }
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const earthRadiusKm = 6371;
  const dLat = toRad(b.latitude - a.latitude);
  const dLng = toRad(b.longitude - a.longitude);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.latitude)) * Math.cos(toRad(b.latitude)) * sinLng * sinLng;
  return 2 * earthRadiusKm * Math.asin(Math.min(1, Math.sqrt(h)));
}

function isFallbackTemplateDay(day: ItineraryDayItem): boolean {
  const firstTitle = day.activities?.[0]?.title || "";
  return firstTitle.startsWith("Iconic Landmark Tour in ");
}

function deduplicateAndSortDays(days: ItineraryDayItem[]): ItineraryDayItem[] {
  const byDayNumber = new Map<number, ItineraryDayItem>();

  for (const day of days) {
    const sortedActivities = (day.activities || [])
      .slice()
      .sort((a, b) => (a.orderIndex ?? 0) - (b.orderIndex ?? 0));
    const normalizedDay: ItineraryDayItem = {
      ...day,
      activities: sortedActivities,
    };

    const existing = byDayNumber.get(day.dayNumber);
    if (!existing) {
      byDayNumber.set(day.dayNumber, normalizedDay);
      continue;
    }

    // Prefer non-fallback AI itinerary day over generic fallback template
    if (isFallbackTemplateDay(existing) && !isFallbackTemplateDay(normalizedDay)) {
      byDayNumber.set(day.dayNumber, normalizedDay);
    }
  }

  return Array.from(byDayNumber.values()).sort((a, b) => a.dayNumber - b.dayNumber);
}

function filterMapOutliers<T extends { coordinate: { latitude: number; longitude: number } }>(
  points: T[]
): T[] {
  if (points.length < 3) return points;

  // Find the point with the most neighbors within 250 km as the destination cluster anchor
  let anchor = points[0];
  let bestCount = -1;
  for (const candidate of points) {
    const count = points.filter(
      (other) => haversineDistanceKm(candidate.coordinate, other.coordinate) <= 250
    ).length;
    if (count > bestCount) {
      bestCount = count;
      anchor = candidate;
    }
  }

  if (bestCount < Math.ceil(points.length / 2)) {
    return points;
  }

  const filtered = points.filter(
    (p) => haversineDistanceKm(anchor.coordinate, p.coordinate) <= 1000
  );
  return filtered.length > 0 ? filtered : points;
}

export const TripDetailsScreen: React.FC<{ navigation: any; route: any }> = ({
  navigation,
  route,
}) => {
  const insets = useSafeAreaInsets();
  const mapRef = useRef<MapView | null>(null);
  const fullMapRef = useRef<MapView | null>(null);
  const { id, title } = route.params;
  const [trip, setTrip] = useState<FullTripDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeDay, setActiveDay] = useState(1);
  const [expandedDays, setExpandedDays] = useState<Record<number, boolean>>({ 1: true });
  const [heroImageError, setHeroImageError] = useState(false);
  const [currentRegion, setCurrentRegion] = useState<Region | null>(null);
  const [fullMapRegion, setFullMapRegion] = useState<Region | null>(null);
  const [isFullMapVisible, setIsFullMapVisible] = useState(false);

  // Refine Modal state
  const [isRefineModalVisible, setIsRefineModalVisible] = useState(false);
  const [refinePrompt, setRefinePrompt] = useState("");
  const [isRefining, setIsRefining] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isUploadingCover, setIsUploadingCover] = useState(false);
  const [isCoverSheetVisible, setIsCoverSheetVisible] = useState(false);
  const [isDeleteSheetVisible, setIsDeleteSheetVisible] = useState(false);

  useEffect(() => {
    let isMounted = true;
    let pollTimer: ReturnType<typeof setTimeout> | null = null;
    let attempts = 0;

    const loadDetails = async () => {
      try {
        const data = await getTripById(id);
        if (!isMounted) return;
        setTrip(data);

        const isStillGenerating =
          data &&
          (data.status === "generating" || data.status === ("saving" as any)) &&
          (!data.days || data.days.length === 0);

        if (isStillGenerating && attempts < 15) {
          attempts++;
          pollTimer = setTimeout(loadDetails, 2000);
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    loadDetails();
    return () => {
      isMounted = false;
      if (pollTimer) clearTimeout(pollTimer);
    };
  }, [id]);

  useEffect(() => {
    if (!loading && trip?.status === "completed") {
      const hasCoordinates = (trip.days || []).some((day) =>
        (day.activities || []).some(
          (act) => act.latitude !== null && act.latitude !== undefined && act.longitude !== null && act.longitude !== undefined
        )
      );
      if (!hasCoordinates) {
        logger.warn("Completed trip rendered with no map coordinates", {
          trip_id: trip.id,
          destination: trip.destination,
          day_count: trip.days?.length ?? 0,
        });
      }
    }
  }, [loading, trip]);

  const toggleDayAccordion = (dayNumber: number) => {
    setExpandedDays((prev) => ({
      ...prev,
      [dayNumber]: !prev[dayNumber],
    }));
  };

  const handlePickGalleryCover = async () => {
    if (isUploadingCover) return;
    try {
      const result = await launchImageLibrary({
        mediaType: "photo",
        includeBase64: true,
        maxWidth: 1600,
        maxHeight: 1600,
        quality: 0.8,
        selectionLimit: 1,
      });

      if (result.didCancel || !result.assets?.length) return;

      const asset = result.assets[0];
      if (!asset.base64) {
        Alert.alert("Error", "Could not read selected image.");
        return;
      }

      setIsUploadingCover(true);
      const optimizedUrl = await updateTripCover(
        id,
        asset.base64,
        asset.type || "image/jpeg"
      );

      if (optimizedUrl) {
        setHeroImageError(false);
        setTrip((prev) => (prev ? { ...prev, coverImageUrl: optimizedUrl } : prev));
      } else {
        Alert.alert("Upload Failed", "Could not update cover image. Please try again.");
      }
    } catch {
      Alert.alert("Error", "Could not open gallery.");
    } finally {
      setIsUploadingCover(false);
    }
  };

  const handleResetCoverImage = async () => {
    if (isUploadingCover) return;
    setIsUploadingCover(true);
    try {
      const defaultUrl = await resetTripCover(id);
      if (defaultUrl) {
        setHeroImageError(false);
        setTrip((prev) => (prev ? { ...prev, coverImageUrl: defaultUrl } : prev));
      } else {
        Alert.alert("Reset Failed", "Could not restore default destination photo.");
      }
    } finally {
      setIsUploadingCover(false);
    }
  };

  const handleChangeCoverImage = () => {
    if (isUploadingCover) return;
    setIsCoverSheetVisible(true);
  };

  const handleDeleteTrip = async () => {
    setIsDeleting(true);
    const ok = await deleteTrip(id);
    setIsDeleting(false);

    if (ok || String(id).startsWith("demo-")) {
      navigation.navigate("MainTabs", { screen: "Home" });
    } else {
      Alert.alert("Delete Failed", "Could not delete this trip. Please try again.");
    }
  };

  const confirmDeleteTrip = () => {
    if (isDeleting) return;
    setIsDeleteSheetVisible(true);
  };

  const handleApplyRefine = (suggestion?: string) => {
    const text = suggestion || refinePrompt;
    if (!text.trim()) return;

    setIsRefining(true);
    setTimeout(() => {
      setIsRefining(false);
      setIsRefineModalVisible(false);
      setRefinePrompt("");
      // Update local trip theme slightly to reflect refinement
      if (trip && trip.days.length > 0) {
        const updatedDays = [...trip.days];
        updatedDays[0].themeTitle = `Refined: ${text} in ${trip.destination}`;
        setTrip({ ...trip, days: updatedDays });
      }
    }, 1200);
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={theme.colors.primary} />
      </View>
    );
  }

  const orderedDays = deduplicateAndSortDays(trip?.days || []);

  const allPlannedActivities = orderedDays.flatMap((day) =>
    (day.activities || []).map((act) => ({
      ...act,
      dayNumber: day.dayNumber,
    }))
  );

  const rawMapPoints = allPlannedActivities
    .map((act) => {
      const hasLat = act.latitude !== null && act.latitude !== undefined && act.latitude !== "";
      const hasLng = act.longitude !== null && act.longitude !== undefined && act.longitude !== "";
      const lat = hasLat ? parseFloat(String(act.latitude)) : NaN;
      const lng = hasLng ? parseFloat(String(act.longitude)) : NaN;
      if (
        !Number.isFinite(lat) ||
        !Number.isFinite(lng) ||
        lat < -90 ||
        lat > 90 ||
        lng < -180 ||
        lng > 180 ||
        (lat === 0 && lng === 0)
      ) {
        return null;
      }
      return {
        ...act,
        coordinate: { latitude: lat, longitude: lng },
      };
    })
    .filter((p): p is NonNullable<typeof p> => p !== null);

  const mapPoints = filterMapOutliers(rawMapPoints).map((point, index) => ({
    ...point,
    pinNumber: index + 1,
  }));

  const getBoundingRegion = () => {
    if (mapPoints.length === 0) {
      return {
        latitude: -8.5194,
        longitude: 115.2632,
        latitudeDelta: 0.12,
        longitudeDelta: 0.12,
      };
    }
    const lats = mapPoints.map((p) => p.coordinate.latitude);
    const lngs = mapPoints.map((p) => p.coordinate.longitude);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const minLng = Math.min(...lngs);
    const maxLng = Math.max(...lngs);
    return {
      latitude: (minLat + maxLat) / 2,
      longitude: (minLng + maxLng) / 2,
      latitudeDelta: Math.max((maxLat - minLat) * 1.6, 0.045),
      longitudeDelta: Math.max((maxLng - minLng) * 1.6, 0.045),
    };
  };

  const mapRegion = getBoundingRegion();

  const fitMapToMarkers = (targetRef = mapRef) => {
    if (!targetRef.current || mapPoints.length === 0) return;
    if (mapPoints.length === 1) {
      targetRef.current.animateToRegion(mapRegion, 400);
      return;
    }
    targetRef.current.fitToCoordinates(
      mapPoints.map((p) => p.coordinate),
      {
        edgePadding: { top: 48, right: 48, bottom: 48, left: 48 },
        animated: true,
      }
    );
  };

  const shortDestination = (trip?.destination || "Bali").split(",")[0].trim();
  const displayTitle =
    title || `${trip?.durationDays || 3} Days in ${shortDestination}`;

  const budgetData = trip?.budgetBreakdown?.items?.length
    ? trip.budgetBreakdown
    : trip?.status === "completed"
      ? {
          totalPerPerson: trip.totalEstimatedCost || 152,
          items: [
            {
              category: "Accommodation",
              description: `${trip.durationDays || 3} nights at mid-range hotels.`,
              amount: Math.round((trip.totalEstimatedCost || 152) * 0.52),
            },
            {
              category: "Food & Drink",
              description: "Mix of casual and nicer dining.",
              amount: Math.round((trip.totalEstimatedCost || 152) * 0.26),
            },
            {
              category: "Attractions",
              description: "Entry fees for museums, parks, and cultural experiences.",
              amount: Math.round((trip.totalEstimatedCost || 152) * 0.13),
            },
            {
              category: "Transportation",
              description: `Local transit and rides within ${shortDestination}.`,
              amount: Math.round((trip.totalEstimatedCost || 152) * 0.09),
            },
          ],
        }
      : null;

  const stayList =
    trip?.accommodations && trip.accommodations.length > 0
      ? trip.accommodations
      : trip?.status === "completed"
        ? [
            {
              name: `${shortDestination} Central Heritage Stay`,
              pricePerNight: trip.budgetLevel === "Luxury" ? 240 : trip.budgetLevel === "Budget" ? 45 : 120,
              description: `Well-rated ${trip.budgetLevel?.toLowerCase() || "comfort"} stay close to major landmarks and dining districts in ${shortDestination}.`,
            },
          ]
        : [];

  return (
    <View style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
        {/* Full-bleed Hero Image with Bottom Curve */}
        <View style={styles.heroImageContainer}>
          <Image
            source={{
              uri:
                !heroImageError && trip?.coverImageUrl
                  ? trip.coverImageUrl
                  : FALLBACK_HERO_IMAGE,
            }}
            style={styles.heroImage}
            onError={() => setHeroImageError(true)}
          />
          <Svg
            style={StyleSheet.absoluteFill}
            width={width}
            height={HERO_HEIGHT - 2}
          >
            <Defs>
              <LinearGradient id="heroScrim" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor="#000000" stopOpacity="0.22" />
                <Stop offset="0.4" stopColor="#000000" stopOpacity="0.1" />
                <Stop offset="1" stopColor="#000000" stopOpacity="0.7" />
              </LinearGradient>
            </Defs>
            <Rect width={width} height={HERO_HEIGHT - 2} fill="url(#heroScrim)" />
          </Svg>

          {/* Top Floating Nav Buttons */}
          <View
            style={[
              styles.navBar,
              { top: Math.max(insets.top, Platform.OS === "android" ? 28 : 12) + 8 },
            ]}
          >
            <TouchableOpacity style={styles.navButton} onPress={() => navigation.goBack()}>
              <ChevronLeft size={22} color={theme.colors.textPrimary} />
            </TouchableOpacity>
            <View style={styles.navRightGroup}>
              <TouchableOpacity
                style={styles.navButton}
                onPress={handleChangeCoverImage}
                disabled={isUploadingCover}
              >
                {isUploadingCover ? (
                  <ActivityIndicator size="small" color={theme.colors.primary} />
                ) : (
                  <Camera size={19} color={theme.colors.textPrimary} />
                )}
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.navButton}
                onPress={confirmDeleteTrip}
                disabled={isDeleting}
              >
                {isDeleting ? (
                  <ActivityIndicator size="small" color={theme.colors.error} />
                ) : (
                  <Trash2 size={19} color={theme.colors.error} />
                )}
              </TouchableOpacity>
            </View>
          </View>

          {/* Hero Bottom Text Overlay */}
          <View style={styles.heroTextOverlay}>
            <View style={styles.heroLocationRow}>
              <MapPin size={15} color="#FFFFFF" />
              <Text style={styles.heroLocationText}>{shortDestination}</Text>
            </View>
            <Text style={styles.heroTitle} numberOfLines={2}>
              {displayTitle}
            </Text>
            <Text style={styles.heroAttribution}>
              Photo on <Text style={styles.heroAttributionBold}>Unsplash</Text>
            </Text>
          </View>

          {/* Convex Bottom Curve Mask */}
          <Svg
            width={width}
            height={CURVE_HEIGHT}
            style={styles.heroCurveSvg}
          >
            <Path
              d={`M0,0 Q${width / 2},${CURVE_HEIGHT * 1.9} ${width},0 L${width},${CURVE_HEIGHT} L0,${CURVE_HEIGHT} Z`}
              fill={theme.colors.surface}
            />
          </Svg>
        </View>

        {/* Stats Row (3 columns with circular light-blue icons) */}
        <View style={styles.statsRow}>
          <View style={styles.statBox}>
            <View style={styles.statIconCircle}>
              <Calendar size={22} color={theme.colors.primary} />
            </View>
            <Text style={styles.statValue}>{trip?.durationDays || 3} days</Text>
            <Text style={styles.statLabel}>Duration</Text>
          </View>

          <View style={styles.statBox}>
            <View style={styles.statIconCircle}>
              <Users size={22} color={theme.colors.primary} />
            </View>
            <Text style={styles.statValue}>{trip?.travelersCount || 1}</Text>
            <Text style={styles.statLabel}>Travelers</Text>
          </View>

          <View style={styles.statBox}>
            <View style={styles.statIconCircle}>
              <Wallet size={22} color={theme.colors.primary} />
            </View>
            <Text style={styles.statValue}>
              ${budgetData?.totalPerPerson || trip?.totalEstimatedCost || 152}
            </Text>
            <Text style={styles.statSubValue}>/ person</Text>
            <Text style={styles.statLabel}>Budget</Text>
          </View>
        </View>

        {/* Interactive Map Section */}
        {mapPoints.length > 0 && (
        <View style={styles.mapSection}>
          <Text style={styles.sectionHeader}>Map</Text>
          <View style={styles.mapContainer}>
            <MapView
              ref={mapRef}
              style={styles.map}
              initialRegion={mapRegion}
              onMapReady={() => fitMapToMarkers(mapRef)}
              onRegionChangeComplete={(reg) => setCurrentRegion(reg)}
              scrollEnabled={true}
              zoomEnabled={true}
            >
              {mapPoints.length > 1 && (
                <Polyline
                  coordinates={mapPoints.map((p) => p.coordinate)}
                  strokeColor="rgba(37, 99, 235, 0.45)"
                  strokeWidth={2.5}
                  lineDashPattern={[6, 4]}
                />
              )}
              {mapPoints.map((point) => (
                <Marker
                  key={point.id || `${point.dayNumber}-${point.pinNumber}`}
                  coordinate={point.coordinate}
                  title={`Day ${point.dayNumber}: ${point.title}`}
                  description={point.locationName || point.description}
                >
                  <View
                    style={[
                      styles.customMarker,
                      point.dayNumber === activeDay && styles.customMarkerActive,
                    ]}
                  >
                    <Text style={styles.markerText}>{point.pinNumber}</Text>
                  </View>
                </Marker>
              ))}
            </MapView>
            <TouchableOpacity
              style={styles.mapExpandButton}
              activeOpacity={0.85}
              onPress={() => setIsFullMapVisible(true)}
            >
              <Maximize2 size={16} color={theme.colors.textPrimary} />
            </TouchableOpacity>
            <View style={styles.mapControlsColumn}>
              <TouchableOpacity
                style={styles.mapRecenterButton}
                activeOpacity={0.85}
                onPress={() => fitMapToMarkers(mapRef)}
              >
                <Navigation size={17} color={theme.colors.primary} />
              </TouchableOpacity>
              <View style={styles.mapZoomGroup}>
                <TouchableOpacity
                  style={styles.mapZoomButton}
                  activeOpacity={0.8}
                  onPress={() => {
                    const base = currentRegion || mapRegion;
                    const nextRegion = {
                      ...base,
                      latitudeDelta: Math.max(base.latitudeDelta * 0.5, 0.004),
                      longitudeDelta: Math.max(base.longitudeDelta * 0.5, 0.004),
                    };
                    setCurrentRegion(nextRegion);
                    mapRef.current?.animateToRegion(nextRegion, 250);
                  }}
                >
                  <Plus size={17} color={theme.colors.textPrimary} />
                </TouchableOpacity>
                <View style={styles.mapZoomDivider} />
                <TouchableOpacity
                  style={styles.mapZoomButton}
                  activeOpacity={0.8}
                  onPress={() => {
                    const base = currentRegion || mapRegion;
                    const nextRegion = {
                      ...base,
                      latitudeDelta: Math.min(base.latitudeDelta * 2, 60),
                      longitudeDelta: Math.min(base.longitudeDelta * 2, 60),
                    };
                    setCurrentRegion(nextRegion);
                    mapRef.current?.animateToRegion(nextRegion, 250);
                  }}
                >
                  <Minus size={17} color={theme.colors.textPrimary} />
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </View>
        )}

        {/* Itinerary Section */}
        <View style={styles.itinerarySection}>
          <Text style={styles.sectionHeader}>Itinerary</Text>
          <Text style={styles.itinerarySubtitle}>Your day-by-day plan</Text>

          {orderedDays.length === 0 && (
            <View style={styles.emptyItineraryBox}>
              {trip?.status === "generating" || trip?.status === ("saving" as any) ? (
                <>
                  <ActivityIndicator size="small" color={theme.colors.primary} />
                  <Text style={styles.emptyItineraryText}>
                    Finalizing your day-by-day itinerary and map...
                  </Text>
                </>
              ) : (
                <Text style={styles.emptyItineraryText}>
                  Itinerary is not available for this trip yet. Please try creating it again.
                </Text>
              )}
            </View>
          )}

          {/* Days Accordion */}
          {orderedDays.map((day) => {
            const isExpanded = expandedDays[day.dayNumber] ?? true;
            const summaryText =
              day.activities?.[0]?.description ||
              `${(day.activities || []).length} activities planned`;

            return (
              <View key={day.id || day.dayNumber} style={styles.dayCard}>
                <TouchableOpacity
                  activeOpacity={0.8}
                  style={styles.dayCardHeader}
                  onPress={() => {
                    toggleDayAccordion(day.dayNumber);
                    setActiveDay(day.dayNumber);
                  }}
                >
                  <View style={styles.dayHeaderLeft}>
                    <View style={styles.dayNumberBadge}>
                      <Text style={styles.dayNumberText}>{day.dayNumber}</Text>
                    </View>
                    <View style={styles.dayHeaderTextCol}>
                      <Text style={styles.dayThemeTitle} numberOfLines={1}>
                        {day.themeTitle}
                      </Text>
                      <Text style={styles.daySubtitle} numberOfLines={1}>
                        {summaryText}
                      </Text>
                    </View>
                  </View>
                  {isExpanded ? (
                    <ChevronUp size={20} color={theme.colors.primary} />
                  ) : (
                    <ChevronDown size={20} color={theme.colors.primary} />
                  )}
                </TouchableOpacity>

                {/* Expanded Activity Timeline */}
                {isExpanded && (
                  <View style={styles.activitiesTimeline}>
                    {(day.activities || []).map((act, actIdx) => (
                      <View key={act.id || actIdx} style={styles.activityItem}>
                        <View style={styles.timelineIndicator}>
                          <View style={styles.timelineDot} />
                          {actIdx < (day.activities || []).length - 1 && (
                            <View style={styles.timelineLine} />
                          )}
                        </View>
                        <View style={styles.activityContent}>
                          <View style={styles.activityTimeSlotRow}>
                            <Text style={styles.activityTimeSlot}>
                              {act.timeSlot.toUpperCase()}
                            </Text>
                            {act.cost > 0 && (
                              <Text style={styles.activityCost}>${act.cost}</Text>
                            )}
                          </View>
                          <Text style={styles.activityTitle}>{act.title}</Text>
                          {act.description ? (
                            <Text style={styles.activityDescription}>{act.description}</Text>
                          ) : null}
                          {act.locationName ? (
                            <View style={styles.locationRow}>
                              <MapPin size={12} color={theme.colors.textMuted} />
                              <Text style={styles.locationText}>{act.locationName}</Text>
                            </View>
                          ) : null}
                        </View>
                      </View>
                    ))}
                  </View>
                )}
              </View>
            );
          })}
        </View>

        {/* Budget Section */}
        {budgetData && (
          <View style={styles.detailsExtraSection}>
            <Text style={styles.sectionHeader}>Budget</Text>
            <View style={styles.budgetCard}>
              <View style={styles.budgetTotalRow}>
                <Text style={styles.budgetTotalLabel}>Total per person</Text>
                <Text style={styles.budgetTotalValue}>${budgetData.totalPerPerson}</Text>
              </View>
              {budgetData.items.map((item, idx) => (
                <View
                  key={`${item.category}-${idx}`}
                  style={[
                    styles.budgetItemRow,
                    idx === budgetData.items.length - 1 && styles.budgetItemRowLast,
                  ]}
                >
                  <View style={styles.budgetItemLeft}>
                    <Text style={styles.budgetItemCategory}>{item.category}</Text>
                    <Text style={styles.budgetItemDesc}>{item.description}</Text>
                  </View>
                  <Text style={styles.budgetItemAmount}>${item.amount}</Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Where to stay Section */}
        {stayList.length > 0 && (
          <View style={styles.detailsExtraSection}>
            <Text style={styles.sectionHeader}>Where to stay</Text>
            {stayList.map((stay, idx) => (
              <View key={`${stay.name}-${idx}`} style={styles.stayCard}>
                <View style={styles.stayCardHeader}>
                  <Text style={styles.stayName}>{stay.name}</Text>
                  <Text style={styles.stayPrice}>${stay.pricePerNight} per night</Text>
                </View>
                <Text style={styles.stayDesc}>{stay.description}</Text>
              </View>
            ))}
          </View>
        )}
      </ScrollView>

      {/* Floating Action Button: Refine with AI */}
      <TouchableOpacity
        style={styles.fabButton}
        activeOpacity={0.85}
        onPress={() => setIsRefineModalVisible(true)}
      >
        <Bot size={24} color="#FFFFFF" />
      </TouchableOpacity>

      {/* Refine with AI Bottom Sheet Modal */}
      <Modal
        visible={isRefineModalVisible}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setIsRefineModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={styles.modalOverlay}
        >
          <View style={styles.bottomSheet}>
            <View style={styles.sheetHeader}>
              <View style={styles.sheetHeaderTitle}>
                <Sparkles size={18} color={theme.colors.primary} />
                <Text style={styles.sheetTitle}>Refine with AI</Text>
              </View>
              <TouchableOpacity
                onPress={() => setIsRefineModalVisible(false)}
                style={styles.sheetCloseButton}
              >
                <X size={20} color={theme.colors.textPrimary} />
              </TouchableOpacity>
            </View>

            <Text style={styles.sheetPromptMessage}>
              Want to tweak this trip? Tell me what to change — or tap a suggestion below.
            </Text>

            {/* Quick Action Suggestion Chips */}
            <View style={styles.suggestionsRow}>
              {[
                "Make it more relaxed",
                "Add more local food",
                "Budget friendly",
                "More beach time",
              ].map((sug) => (
                <TouchableOpacity
                  key={sug}
                  style={styles.sheetChip}
                  onPress={() => handleApplyRefine(sug)}
                >
                  <Text style={styles.sheetChipText}>{sug}</Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* Prompt Input */}
            <View style={styles.sheetInputRow}>
              <TextInput
                placeholder="Tell me what to change..."
                placeholderTextColor={theme.colors.textMuted}
                value={refinePrompt}
                onChangeText={setRefinePrompt}
                style={styles.sheetTextInput}
                onSubmitEditing={() => handleApplyRefine()}
              />
              <TouchableOpacity
                style={[
                  styles.sheetSendButton,
                  !refinePrompt.trim() && styles.sheetSendButtonDisabled,
                ]}
                disabled={!refinePrompt.trim() || isRefining}
                onPress={() => handleApplyRefine()}
              >
                {isRefining ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Send size={18} color="#FFFFFF" />
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Full-Screen Interactive Map Modal */}
      <Modal
        visible={isFullMapVisible}
        animationType="slide"
        onRequestClose={() => setIsFullMapVisible(false)}
      >
        <View style={styles.fullMapContainer}>
          <MapView
            ref={fullMapRef}
            style={styles.fullMapView}
            initialRegion={mapRegion}
            onMapReady={() => fitMapToMarkers(fullMapRef)}
            onRegionChangeComplete={(reg) => setFullMapRegion(reg)}
            scrollEnabled={true}
            zoomEnabled={true}
          >
            {mapPoints.length > 1 && (
              <Polyline
                coordinates={mapPoints.map((p) => p.coordinate)}
                strokeColor="rgba(37, 99, 235, 0.55)"
                strokeWidth={3}
                lineDashPattern={[6, 4]}
              />
            )}
            {mapPoints.map((point) => (
              <Marker
                key={`full-${point.id || `${point.dayNumber}-${point.pinNumber}`}`}
                coordinate={point.coordinate}
                title={`Day ${point.dayNumber}: ${point.title}`}
                description={point.locationName || point.description}
              >
                <View
                  style={[
                    styles.customMarker,
                    point.dayNumber === activeDay && styles.customMarkerActive,
                  ]}
                >
                  <Text style={styles.markerText}>{point.pinNumber}</Text>
                </View>
              </Marker>
            ))}
          </MapView>

          {/* Top Bar */}
          <View style={[styles.fullMapHeader, { top: insets.top + 12 }]}>
            <TouchableOpacity
              style={styles.fullMapCloseBtn}
              activeOpacity={0.85}
              onPress={() => setIsFullMapVisible(false)}
            >
              <X size={20} color={theme.colors.textPrimary} />
            </TouchableOpacity>
            <View style={styles.fullMapTitlePill}>
              <MapPin size={14} color={theme.colors.primary} />
              <Text style={styles.fullMapTitle} numberOfLines={1}>
                {shortDestination} Map
              </Text>
            </View>
            <View style={{ width: 40 }} />
          </View>

          {/* Bottom-Right Map Controls */}
          <View style={[styles.fullMapControls, { bottom: insets.bottom + 24 }]}>
            <TouchableOpacity
              style={styles.mapRecenterButton}
              activeOpacity={0.85}
              onPress={() => fitMapToMarkers(fullMapRef)}
            >
              <Navigation size={18} color={theme.colors.primary} />
            </TouchableOpacity>
            <View style={styles.mapZoomGroup}>
              <TouchableOpacity
                style={styles.mapZoomButton}
                activeOpacity={0.8}
                onPress={() => {
                  const base = fullMapRegion || mapRegion;
                  const nextRegion = {
                    ...base,
                    latitudeDelta: Math.max(base.latitudeDelta * 0.5, 0.004),
                    longitudeDelta: Math.max(base.longitudeDelta * 0.5, 0.004),
                  };
                  setFullMapRegion(nextRegion);
                  fullMapRef.current?.animateToRegion(nextRegion, 250);
                }}
              >
                <Plus size={18} color={theme.colors.textPrimary} />
              </TouchableOpacity>
              <View style={styles.mapZoomDivider} />
              <TouchableOpacity
                style={styles.mapZoomButton}
                activeOpacity={0.8}
                onPress={() => {
                  const base = fullMapRegion || mapRegion;
                  const nextRegion = {
                    ...base,
                    latitudeDelta: Math.min(base.latitudeDelta * 2, 60),
                    longitudeDelta: Math.min(base.longitudeDelta * 2, 60),
                  };
                  setFullMapRegion(nextRegion);
                  fullMapRef.current?.animateToRegion(nextRegion, 250);
                }}
              >
                <Minus size={18} color={theme.colors.textPrimary} />
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Cover Photo Options Action Sheet (Cancel at the bottom) */}
      <Modal
        visible={isCoverSheetVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setIsCoverSheetVisible(false)}
      >
        <TouchableOpacity
          style={styles.coverSheetBackdrop}
          activeOpacity={1}
          onPress={() => setIsCoverSheetVisible(false)}
        >
          <View style={[styles.coverSheetContainer, { paddingBottom: insets.bottom + 16 }]}>
            <View style={styles.coverSheetCard}>
              <Text style={styles.coverSheetTitle}>Update Cover Photo</Text>
              <TouchableOpacity
                style={styles.coverSheetOption}
                activeOpacity={0.75}
                onPress={() => {
                  setIsCoverSheetVisible(false);
                  handlePickGalleryCover();
                }}
              >
                <ImageIcon size={19} color={theme.colors.primary} />
                <Text style={styles.coverSheetOptionText}>Choose from Gallery</Text>
              </TouchableOpacity>
              <View style={styles.coverSheetDivider} />
              <TouchableOpacity
                style={styles.coverSheetOption}
                activeOpacity={0.75}
                onPress={() => {
                  setIsCoverSheetVisible(false);
                  handleResetCoverImage();
                }}
              >
                <RotateCcw size={19} color={theme.colors.textPrimary} />
                <Text style={styles.coverSheetOptionText}>Reset to Default Photo</Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={styles.coverSheetCancelBtn}
              activeOpacity={0.85}
              onPress={() => setIsCoverSheetVisible(false)}
            >
              <Text style={styles.coverSheetCancelText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Delete Trip Confirmation Action Sheet */}
      <Modal
        visible={isDeleteSheetVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setIsDeleteSheetVisible(false)}
      >
        <TouchableOpacity
          style={styles.coverSheetBackdrop}
          activeOpacity={1}
          onPress={() => setIsDeleteSheetVisible(false)}
        >
          <View style={[styles.coverSheetContainer, { paddingBottom: insets.bottom + 16 }]}>
            <View style={styles.coverSheetCard}>
              <Text style={styles.coverSheetTitle}>
                Delete this trip? This action cannot be undone.
              </Text>
              <TouchableOpacity
                style={styles.coverSheetOption}
                activeOpacity={0.75}
                onPress={() => {
                  setIsDeleteSheetVisible(false);
                  handleDeleteTrip();
                }}
              >
                <Trash2 size={19} color={theme.colors.error} />
                <Text style={styles.deleteSheetConfirmText}>Delete Trip</Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={styles.coverSheetCancelBtn}
              activeOpacity={0.85}
              onPress={() => setIsDeleteSheetVisible(false)}
            >
              <Text style={styles.deleteSheetCancelText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  coverSheetBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.45)",
    justifyContent: "flex-end",
  },
  coverSheetContainer: {
    paddingHorizontal: theme.spacing.lg,
    gap: 10,
  },
  coverSheetCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    overflow: "hidden",
  },
  coverSheetTitle: {
    fontSize: 13,
    fontWeight: "600",
    color: theme.colors.textSecondary,
    textAlign: "center",
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.borderLight,
  },
  coverSheetOption: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 16,
    gap: 10,
  },
  coverSheetOptionText: {
    fontSize: 16,
    fontWeight: "600",
    color: theme.colors.textPrimary,
  },
  coverSheetDivider: {
    height: 1,
    backgroundColor: theme.colors.borderLight,
  },
  coverSheetCancelBtn: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: "center",
  },
  coverSheetCancelText: {
    fontSize: 16,
    fontWeight: "700",
    color: theme.colors.error,
  },
  deleteSheetConfirmText: {
    fontSize: 16,
    fontWeight: "700",
    color: theme.colors.error,
  },
  deleteSheetCancelText: {
    fontSize: 16,
    fontWeight: "700",
    color: theme.colors.textPrimary,
  },
  safeArea: {
    flex: 1,
    backgroundColor: theme.colors.surface,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: theme.colors.surface,
  },
  content: {
    paddingBottom: 100,
    backgroundColor: theme.colors.surface,
  },
  navBar: {
    position: "absolute",
    left: 0,
    right: 0,
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: theme.spacing.lg,
    zIndex: 10,
  },
  navRightGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  navButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    ...theme.shadows.md,
  },
  heroImageContainer: {
    height: HERO_HEIGHT,
    width: "100%",
    position: "relative",
    backgroundColor: theme.colors.surface,
  },
  heroImage: {
    width: "100%",
    height: "100%",
  },
  heroTextOverlay: {
    position: "absolute",
    left: theme.spacing.lg,
    right: theme.spacing.lg,
    bottom: CURVE_HEIGHT + 10,
  },
  heroLocationRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 4,
  },
  heroLocationText: {
    fontSize: 15,
    fontWeight: "600",
    color: "#FFFFFF",
    marginLeft: 5,
  },
  heroTitle: {
    fontSize: 30,
    fontWeight: "800",
    lineHeight: 36,
    letterSpacing: -0.5,
    color: "#FFFFFF",
  },
  heroAttribution: {
    fontSize: 11,
    color: "rgba(255, 255, 255, 0.85)",
    textAlign: "right",
    marginTop: 6,
  },
  heroAttributionBold: {
    fontWeight: "700",
    color: "#FFFFFF",
  },
  heroCurveSvg: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
  },
  statsRow: {
    flexDirection: "row",
    paddingHorizontal: theme.spacing.lg,
    justifyContent: "space-between",
    marginTop: -2,
    paddingTop: 14,
    paddingBottom: 8,
    backgroundColor: theme.colors.surface,
  },
  statBox: {
    flex: 1,
    alignItems: "center",
  },
  statIconCircle: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: theme.colors.primaryLight,
    alignItems: "center",
    justifyContent: "center",
  },
  statValue: {
    fontSize: 16,
    fontWeight: "700",
    color: theme.colors.textPrimary,
    marginTop: 10,
  },
  statSubValue: {
    fontSize: 13,
    color: theme.colors.textSecondary,
    marginTop: 2,
  },
  statLabel: {
    fontSize: 13,
    color: theme.colors.textSecondary,
    marginTop: 2,
  },
  mapSection: {
    marginTop: theme.spacing.xl,
    paddingHorizontal: theme.spacing.lg,
  },
  sectionHeader: {
    fontSize: 20,
    fontWeight: "700",
    color: theme.colors.textPrimary,
    marginBottom: 4,
  },
  mapContainer: {
    height: 195,
    borderRadius: 18,
    overflow: "hidden",
    marginTop: theme.spacing.sm,
    position: "relative",
    borderWidth: 1,
    borderColor: theme.colors.borderLight,
    ...theme.shadows.sm,
  },
  map: {
    width: "100%",
    height: "100%",
  },
  mapExpandButton: {
    position: "absolute",
    top: 10,
    left: 10,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(255, 255, 255, 0.94)",
    alignItems: "center",
    justifyContent: "center",
    ...theme.shadows.sm,
  },
  fullMapContainer: {
    flex: 1,
    backgroundColor: theme.colors.surface,
  },
  fullMapView: {
    flex: 1,
  },
  fullMapHeader: {
    position: "absolute",
    left: theme.spacing.lg,
    right: theme.spacing.lg,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  fullMapCloseBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    ...theme.shadows.md,
  },
  fullMapTitlePill: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    maxWidth: width * 0.55,
    ...theme.shadows.md,
  },
  fullMapTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: theme.colors.textPrimary,
    marginLeft: 6,
  },
  fullMapControls: {
    position: "absolute",
    right: theme.spacing.lg,
    alignItems: "center",
    gap: 10,
  },
  mapControlsColumn: {
    position: "absolute",
    top: 10,
    right: 10,
    alignItems: "center",
    gap: 8,
  },
  mapRecenterButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(255, 255, 255, 0.94)",
    alignItems: "center",
    justifyContent: "center",
    ...theme.shadows.sm,
  },
  mapZoomGroup: {
    backgroundColor: "rgba(255, 255, 255, 0.94)",
    borderRadius: 12,
    overflow: "hidden",
    ...theme.shadows.sm,
  },
  mapZoomButton: {
    width: 36,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
  },
  mapZoomDivider: {
    height: 1,
    backgroundColor: theme.colors.borderLight,
  },
  customMarker: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: "#60A5FA",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: "#FFFFFF",
    ...theme.shadows.md,
  },
  customMarkerActive: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: theme.colors.primary,
  },
  markerText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "800",
  },
  itinerarySection: {
    marginTop: theme.spacing.xl,
    paddingHorizontal: theme.spacing.lg,
  },
  detailsExtraSection: {
    marginTop: theme.spacing.lg,
    paddingHorizontal: theme.spacing.lg,
  },
  budgetCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    paddingHorizontal: 18,
    paddingVertical: 14,
    marginTop: 8,
    ...theme.shadows.sm,
  },
  budgetTotalRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
  },
  budgetTotalLabel: {
    fontSize: 16,
    fontWeight: "700",
    color: "#111827",
  },
  budgetTotalValue: {
    fontSize: 20,
    fontWeight: "800",
    color: theme.colors.primary,
  },
  budgetItemRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    paddingVertical: 13,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
  },
  budgetItemRowLast: {
    borderBottomWidth: 0,
    paddingBottom: 4,
  },
  budgetItemLeft: {
    flex: 1,
    paddingRight: 14,
  },
  budgetItemCategory: {
    fontSize: 15,
    fontWeight: "700",
    color: "#111827",
  },
  budgetItemDesc: {
    fontSize: 13.5,
    color: "#6B7280",
    marginTop: 3,
    lineHeight: 19,
  },
  budgetItemAmount: {
    fontSize: 15.5,
    fontWeight: "700",
    color: "#111827",
  },
  stayCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    padding: 18,
    marginTop: 8,
    marginBottom: 6,
    ...theme.shadows.sm,
  },
  stayCardHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 10,
  },
  stayName: {
    flex: 1,
    fontSize: 16,
    fontWeight: "700",
    color: "#111827",
  },
  stayPrice: {
    fontSize: 14,
    fontWeight: "700",
    color: theme.colors.primary,
  },
  stayDesc: {
    fontSize: 13.5,
    color: "#6B7280",
    marginTop: 8,
    lineHeight: 20,
  },
  itinerarySubtitle: {
    fontSize: 14,
    color: theme.colors.textSecondary,
    marginBottom: theme.spacing.md,
  },
  emptyItineraryBox: {
    backgroundColor: "#F8FAFC",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: theme.colors.borderLight,
    padding: theme.spacing.lg,
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  emptyItineraryText: {
    fontSize: 14,
    color: theme.colors.textSecondary,
    textAlign: "center",
  },
  dayCard: {
    backgroundColor: "#F8FAFC",
    borderRadius: 16,
    marginBottom: theme.spacing.md,
    borderWidth: 1,
    borderColor: theme.colors.borderLight,
    overflow: "hidden",
    ...theme.shadows.sm,
  },
  dayCardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: theme.spacing.md,
    backgroundColor: "#F1F5F9",
  },
  dayHeaderLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  dayNumberBadge: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: theme.colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  dayNumberText: {
    fontSize: 15,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  dayHeaderTextCol: {
    marginLeft: 12,
    flex: 1,
    paddingRight: 8,
  },
  dayThemeTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: theme.colors.textPrimary,
  },
  daySubtitle: {
    fontSize: 13,
    color: theme.colors.textSecondary,
    marginTop: 2,
  },
  activitiesTimeline: {
    paddingHorizontal: theme.spacing.lg,
    paddingBottom: theme.spacing.md,
    backgroundColor: theme.colors.surface,
  },
  activityItem: {
    flexDirection: "row",
    marginTop: 10,
  },
  timelineIndicator: {
    alignItems: "center",
    width: 20,
    marginRight: 10,
  },
  timelineDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: theme.colors.primary,
    marginTop: 5,
  },
  timelineLine: {
    width: 2,
    flex: 1,
    backgroundColor: theme.colors.border,
    marginTop: 4,
  },
  activityContent: {
    flex: 1,
    backgroundColor: theme.colors.surfaceSecondary,
    padding: theme.spacing.md,
    borderRadius: theme.borderRadius.lg,
  },
  activityTimeSlotRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 4,
  },
  activityTimeSlot: {
    ...theme.typography.micro,
    color: theme.colors.primary,
    fontWeight: "700",
  },
  activityCost: {
    ...theme.typography.caption,
    color: theme.colors.textPrimary,
    fontWeight: "700",
  },
  activityTitle: {
    ...theme.typography.bodyMedium,
    color: theme.colors.textPrimary,
    fontWeight: "700",
  },
  activityDescription: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
    marginTop: 4,
    lineHeight: 18,
  },
  locationRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 6,
  },
  locationText: {
    ...theme.typography.micro,
    color: theme.colors.textMuted,
    marginLeft: 4,
  },
  fabButton: {
    position: "absolute",
    bottom: 24,
    right: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: theme.colors.primary,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 4,
    borderColor: "rgba(37, 99, 235, 0.2)",
    ...theme.shadows.lg,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.45)",
    justifyContent: "flex-end",
  },
  bottomSheet: {
    backgroundColor: theme.colors.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: theme.spacing.xl,
    paddingBottom: Platform.OS === "ios" ? 40 : 24,
    ...theme.shadows.lg,
  },
  sheetHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  sheetHeaderTitle: {
    flexDirection: "row",
    alignItems: "center",
  },
  sheetTitle: {
    ...theme.typography.title2,
    color: theme.colors.textPrimary,
    marginLeft: 8,
  },
  sheetCloseButton: {
    padding: 4,
  },
  sheetPromptMessage: {
    ...theme.typography.body,
    color: theme.colors.textSecondary,
    marginBottom: theme.spacing.md,
  },
  suggestionsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginBottom: theme.spacing.md,
  },
  sheetChip: {
    backgroundColor: theme.colors.surfaceSecondary,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: theme.borderRadius.full,
    marginRight: 8,
    marginBottom: 8,
  },
  sheetChipText: {
    ...theme.typography.caption,
    color: theme.colors.primary,
    fontWeight: "600",
  },
  sheetInputRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 8,
  },
  sheetTextInput: {
    flex: 1,
    backgroundColor: theme.colors.surfaceSecondary,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: theme.borderRadius.full,
    ...theme.typography.body,
    color: theme.colors.textPrimary,
  },
  sheetSendButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: theme.colors.primary,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 10,
  },
  sheetSendButtonDisabled: {
    backgroundColor: theme.colors.border,
  },
});
