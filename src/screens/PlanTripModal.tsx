import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  Alert,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { theme } from "../theme";
import { Button } from "../components/common/Button";
import { Chip } from "../components/common/Chip";
import { useAuth } from "../services/authContext";
import { API_BASE_URL } from "../services/api";
import { logger, SentryTracker, startSpan } from "../services/sentry";
import {
  X,
  Search,
  Sparkles,
  Users,
  Minus,
  Plus,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
} from "lucide-react-native";

const INTEREST_OPTIONS = [
  "Adventure",
  "Beaches",
  "Food & drink",
  "Culture",
  "Nature",
  "Nightlife",
  "Shopping",
  "History",
  "Relaxation",
  "Road trips",
];

const BUDGET_OPTIONS = ["Budget", "Comfort", "Luxury"];
const PACE_OPTIONS = ["Relaxed", "Balanced", "Fast-paced"];

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const WEEK_DAYS = ["S", "M", "T", "W", "T", "F", "S"];

export const PlanTripModal: React.FC<{ navigation: any; route: any }> = ({
  navigation,
  route,
}) => {
  const { user } = useAuth();
  const initialDestination = route.params?.destination || "";

  // Form State
  const [destination, setDestination] = useState(initialDestination);
  const [travelersCount, setTravelersCount] = useState(1);
  const [budgetLevel, setBudgetLevel] = useState("Comfort");
  const [travelPace, setTravelPace] = useState("Balanced");
  const [selectedInterests, setSelectedInterests] = useState<string[]>([
    "Culture",
    "Nature",
    "Food & drink",
  ]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Today reference (normalized to midnight)
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  // Current month & year as default
  const [currentMonthDate, setCurrentMonthDate] = useState(
    new Date(today.getFullYear(), today.getMonth(), 1)
  );

  // Pre-select today's date as Start Date by default
  const [startDate, setStartDate] = useState<Date | null>(today);
  const [endDate, setEndDate] = useState<Date | null>(null);
  const [durationDays, setDurationDays] = useState(1);

  // Active selection target: "start" | "end"
  const [activeSelection, setActiveSelection] = useState<"start" | "end">("end");

  // Prevent navigating to past months
  const isPrevMonthDisabled =
    currentMonthDate.getFullYear() <= today.getFullYear() &&
    currentMonthDate.getMonth() <= today.getMonth();

  const handlePrevMonth = () => {
    if (isPrevMonthDisabled) return;
    setCurrentMonthDate(
      new Date(currentMonthDate.getFullYear(), currentMonthDate.getMonth() - 1, 1)
    );
  };

  const handleNextMonth = () => {
    setCurrentMonthDate(
      new Date(currentMonthDate.getFullYear(), currentMonthDate.getMonth() + 1, 1)
    );
  };

  const handleSelectDay = (day: number) => {
    const selected = new Date(
      currentMonthDate.getFullYear(),
      currentMonthDate.getMonth(),
      day
    );
    selected.setHours(0, 0, 0, 0);

    // Disable past dates
    if (selected.getTime() < today.getTime()) {
      return;
    }

    // Step 1: Picking START date
    if (!startDate || activeSelection === "start") {
      if (endDate && selected.getTime() > endDate.getTime()) {
        // Selected date is after existing end date -> set new start and reset end
        setStartDate(selected);
        setEndDate(null);
        setDurationDays(1);
        setActiveSelection("end");
      } else {
        setStartDate(selected);
        if (endDate) {
          const diffMs = endDate.getTime() - selected.getTime();
          const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24)) + 1;
          setDurationDays(Math.max(1, diffDays));
        } else {
          setDurationDays(1);
          setActiveSelection("end"); // Auto-advance to let user pick End Date next
        }
      }
      return;
    }

    // Step 2: Picking or adjusting END date
    if (activeSelection === "end") {
      if (startDate && selected.getTime() < startDate.getTime()) {
        // Tapped before start date -> update start date to earlier
        setStartDate(selected);
        if (endDate) {
          const diffMs = endDate.getTime() - selected.getTime();
          const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24)) + 1;
          setDurationDays(Math.max(1, diffDays));
        } else {
          setDurationDays(1);
        }
      } else {
        // Update end date: can be increased or decreased freely, start date stays intact!
        setEndDate(selected);
        if (startDate) {
          const diffMs = selected.getTime() - startDate.getTime();
          const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24)) + 1;
          setDurationDays(Math.max(1, diffDays));
        }
      }
    }
  };

  const formatDateLabel = () => {
    if (startDate && endDate) {
      const startStr = `${MONTH_NAMES[startDate.getMonth()].slice(0, 3)} ${startDate.getDate()}`;
      const endStr = `${MONTH_NAMES[endDate.getMonth()].slice(0, 3)} ${endDate.getDate()}`;
      return `${startStr} - ${endStr} (${durationDays} days)`;
    } else if (startDate) {
      const startStr = `${MONTH_NAMES[startDate.getMonth()].slice(0, 3)} ${startDate.getDate()}`;
      return `From ${startStr} — Please select end date`;
    }
    return "Select your dates";
  };

  const year = currentMonthDate.getFullYear();
  const month = currentMonthDate.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstDayIndex = new Date(year, month, 1).getDay();

  const calendarCells: (number | null)[] = [];
  for (let i = 0; i < firstDayIndex; i++) {
    calendarCells.push(null);
  }
  for (let d = 1; d <= daysInMonth; d++) {
    calendarCells.push(d);
  }

  const isSameDay = (d1: Date, d2: Date) => {
    return (
      d1.getFullYear() === d2.getFullYear() &&
      d1.getMonth() === d2.getMonth() &&
      d1.getDate() === d2.getDate()
    );
  };

  const isBetween = (target: Date, start: Date, end: Date) => {
    const t = new Date(target.getFullYear(), target.getMonth(), target.getDate()).getTime();
    const s = new Date(start.getFullYear(), start.getMonth(), start.getDate()).getTime();
    const e = new Date(end.getFullYear(), end.getMonth(), end.getDate()).getTime();
    return t > s && t < e;
  };

  // Toggle interest
  const toggleInterest = (interest: string) => {
    if (selectedInterests.includes(interest)) {
      setSelectedInterests(selectedInterests.filter((item) => item !== interest));
    } else {
      setSelectedInterests([...selectedInterests, interest]);
    }
  };

  const handleGenerate = async () => {
    if (!destination.trim()) {
      Alert.alert("Destination Required", "Please enter a destination to visit (e.g. Tokyo, Japan).");
      return;
    }

    if (!startDate) {
      Alert.alert("Dates Required", "Please select your travel dates on the calendar.");
      return;
    }

    const finalDuration = durationDays > 0 ? durationDays : 1;
    const startTime = Date.now();

    setIsSubmitting(true);
    try {
      await startSpan(
        {
          op: "trip.generate",
          name: "POST /api/trips/generate",
        },
        async (span) => {
          span.setAttribute("trip.destination", destination.trim());
          span.setAttribute("trip.duration_days", finalDuration);
          span.setAttribute("trip.budget_level", budgetLevel);
          span.setAttribute("trip.travel_pace", travelPace);

          const response = await fetch(`${API_BASE_URL}/api/trips/generate`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              clerkId: user?.clerkId,
              destination: destination.trim(),
              startDate: startDate ? startDate.toISOString().split("T")[0] : undefined,
              endDate: endDate ? endDate.toISOString().split("T")[0] : startDate.toISOString().split("T")[0],
              durationDays: finalDuration,
              travelersCount,
              budgetLevel,
              travelPace,
              interests: selectedInterests,
            }),
          });

          span.setAttribute("http.response.status_code", response.status);
          const data = await response.json();

          if (data.success && data.tripId) {
            span.setAttribute("trip.id", data.tripId);
            logger.info("Trip generation requested", {
              trip_id: data.tripId,
              destination: destination.trim(),
              duration_days: finalDuration,
              travelers_count: travelersCount,
              budget_level: budgetLevel,
              travel_pace: travelPace,
              interest_count: selectedInterests.length,
              duration_ms: Date.now() - startTime,
            });
            navigation.replace("GeneratingTrip", {
              tripId: data.tripId,
              destination: destination.trim(),
              durationDays: finalDuration,
            });
          } else {
            logger.warn("Trip generation returned fallback response", {
              destination: destination.trim(),
              duration_days: finalDuration,
              status_code: response.status,
              duration_ms: Date.now() - startTime,
            });
            navigation.replace("TripDetails", {
              id: data.tripId || "demo-bali",
              title: `${finalDuration} Days in ${destination}`,
            });
          }
        }
      );
    } catch (err: any) {
      logger.error("Trip generation request failed", {
        destination: destination.trim(),
        duration_days: finalDuration,
        error_message: err?.message || "Network error",
        duration_ms: Date.now() - startTime,
      });
      SentryTracker.captureException(err, {
        flow: "PlanTripModal.handleGenerate",
        destination: destination.trim(),
      });
      navigation.replace("TripDetails", {
        id: "demo-bali",
        title: `${finalDuration} Days in ${destination}`,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <SafeAreaView edges={["top", "bottom"]} style={styles.safeArea}>
      {/* Top Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.closeButton} onPress={() => navigation.goBack()}>
          <X size={22} color={theme.colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Plan a trip</Text>
        <View style={{ width: 36 }} />
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Assistant Note */}
        <View style={styles.assistantNoteCard}>
          <View style={styles.assistantIconContainer}>
            <Sparkles size={18} color="#FFFFFF" />
          </View>
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={styles.assistantTitle}>Hi! I'm your AI travel assistant.</Text>
            <Text style={styles.assistantSubtitle}>
              Tell me a few details and I'll craft a day-by-day itinerary.
            </Text>
          </View>
        </View>

        {/* 1. Destination Input */}
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>Where to?</Text>
          <View style={styles.searchContainer}>
            <Search size={20} color={theme.colors.textMuted} style={styles.searchIcon} />
            <TextInput
              placeholder="e.g. Tokyo, Japan"
              placeholderTextColor={theme.colors.textMuted}
              value={destination}
              onChangeText={setDestination}
              style={styles.textInput}
            />
          </View>
        </View>

        {/* 2. When? Date Range Calendar */}
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>When?</Text>
          <View style={styles.calendarCard}>
            {/* Header: Select your dates */}
            <View style={styles.calendarHeaderRow}>
              <CalendarIcon size={18} color={theme.colors.primary} />
              <Text style={styles.calendarHeaderLabel}>{formatDateLabel()}</Text>
            </View>

            {/* Quick Toggle: Selecting Start or End Date */}
            <View style={styles.dateSelectorTabs}>
              <TouchableOpacity
                activeOpacity={0.8}
                style={[
                  styles.dateSelectorTab,
                  activeSelection === "start" && styles.dateSelectorTabActive,
                ]}
                onPress={() => setActiveSelection("start")}
              >
                <Text style={styles.dateSelectorSubLabel}>Start Date</Text>
                <Text
                  style={[
                    styles.dateSelectorMainDate,
                    activeSelection === "start" && styles.dateSelectorMainDateActive,
                  ]}
                >
                  {startDate
                    ? `${MONTH_NAMES[startDate.getMonth()].slice(0, 3)} ${startDate.getDate()}`
                    : "Select"}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.8}
                style={[
                  styles.dateSelectorTab,
                  activeSelection === "end" && styles.dateSelectorTabActive,
                ]}
                onPress={() => setActiveSelection("end")}
              >
                <Text style={styles.dateSelectorSubLabel}>End Date</Text>
                <Text
                  style={[
                    styles.dateSelectorMainDate,
                    activeSelection === "end" && styles.dateSelectorMainDateActive,
                  ]}
                >
                  {endDate
                    ? `${MONTH_NAMES[endDate.getMonth()].slice(0, 3)} ${endDate.getDate()}`
                    : "Select"}
                </Text>
              </TouchableOpacity>
            </View>

            {/* Month & Year Navigation */}
            <View style={styles.monthNavRow}>
              <TouchableOpacity
                onPress={handlePrevMonth}
                disabled={isPrevMonthDisabled}
                style={[
                  styles.monthNavBtn,
                  isPrevMonthDisabled && styles.monthNavBtnDisabled,
                ]}
              >
                <ChevronLeft
                  size={20}
                  color={
                    isPrevMonthDisabled
                      ? theme.colors.textMuted
                      : theme.colors.textPrimary
                  }
                />
              </TouchableOpacity>
              <Text style={styles.monthNavTitle}>
                {MONTH_NAMES[currentMonthDate.getMonth()]} {currentMonthDate.getFullYear()}
              </Text>
              <TouchableOpacity onPress={handleNextMonth} style={styles.monthNavBtn}>
                <ChevronRight size={20} color={theme.colors.textPrimary} />
              </TouchableOpacity>
            </View>

            {/* Weekday Labels (S M T W T F S) */}
            <View style={styles.weekdaysRow}>
              {WEEK_DAYS.map((w, idx) => (
                <Text key={idx} style={styles.weekdayLabel}>
                  {w}
                </Text>
              ))}
            </View>

            {/* Days Grid */}
            <View style={styles.daysGrid}>
              {calendarCells.map((day, idx) => {
                if (day === null) {
                  return <View key={`empty-${idx}`} style={styles.dayCellContainer} />;
                }

                const thisDate = new Date(
                  currentMonthDate.getFullYear(),
                  currentMonthDate.getMonth(),
                  day
                );
                thisDate.setHours(0, 0, 0, 0);

                const isPast = thisDate.getTime() < today.getTime();
                const isStart = startDate ? isSameDay(thisDate, startDate) : false;
                const isEnd = endDate ? isSameDay(thisDate, endDate) : false;
                const inRange =
                  startDate && endDate ? isBetween(thisDate, startDate, endDate) : false;

                return (
                  <TouchableOpacity
                    key={`day-${day}`}
                    disabled={isPast}
                    activeOpacity={0.7}
                    style={[
                      styles.dayCellContainer,
                      inRange && styles.dayInRangeContainer,
                      isStart && styles.dayStartContainer,
                      isEnd && styles.dayEndContainer,
                      isPast && styles.dayPastContainer,
                    ]}
                    onPress={() => handleSelectDay(day)}
                  >
                    <View
                      style={[
                        styles.dayNumberCircle,
                        (isStart || isEnd) && styles.dayNumberCircleSelected,
                      ]}
                    >
                      <Text
                        style={[
                          styles.dayNumberText,
                          inRange && styles.dayNumberTextInRange,
                          (isStart || isEnd) && styles.dayNumberTextSelected,
                          isPast && styles.dayNumberTextPast,
                        ]}
                      >
                        {day}
                      </Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </View>

        {/* 3. Budget Level */}
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>Budget (per person)</Text>
          <View style={styles.pillsRow}>
            {BUDGET_OPTIONS.map((tier) => (
              <TouchableOpacity
                key={tier}
                style={[
                  styles.pillButton,
                  budgetLevel === tier && styles.pillButtonSelected,
                ]}
                onPress={() => setBudgetLevel(tier)}
              >
                <Text
                  style={[
                    styles.pillButtonText,
                    budgetLevel === tier && styles.pillButtonTextSelected,
                  ]}
                >
                  {tier}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* 4. Travelers Count */}
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>Travelers</Text>
          <View style={styles.travelerCard}>
            <View style={styles.travelerInfo}>
              <Users size={20} color={theme.colors.primary} />
              <Text style={styles.travelerText}>
                {travelersCount} {travelersCount === 1 ? "traveler" : "travelers"}
              </Text>
            </View>
            <View style={styles.counterRow}>
              <TouchableOpacity
                style={[styles.counterButton, travelersCount <= 1 && styles.counterButtonDisabled]}
                disabled={travelersCount <= 1}
                onPress={() => setTravelersCount((prev) => Math.max(1, prev - 1))}
              >
                <Minus size={16} color={travelersCount <= 1 ? theme.colors.textMuted : theme.colors.textPrimary} />
              </TouchableOpacity>
              <Text style={styles.counterValue}>{travelersCount}</Text>
              <TouchableOpacity
                style={styles.counterButton}
                onPress={() => setTravelersCount((prev) => prev + 1)}
              >
                <Plus size={16} color={theme.colors.textPrimary} />
              </TouchableOpacity>
            </View>
          </View>
        </View>

        {/* 5. Interests Multi-select */}
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>Interests</Text>
          <View style={styles.chipsWrap}>
            {INTEREST_OPTIONS.map((interest) => (
              <Chip
                key={interest}
                label={interest}
                selected={selectedInterests.includes(interest)}
                onPress={() => toggleInterest(interest)}
              />
            ))}
          </View>
        </View>

        {/* 6. Travel Pace */}
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>Travel pace</Text>
          <View style={styles.pillsRow}>
            {PACE_OPTIONS.map((pace) => (
              <TouchableOpacity
                key={pace}
                style={[
                  styles.pillButton,
                  travelPace === pace && styles.pillButtonSelected,
                ]}
                onPress={() => setTravelPace(pace)}
              >
                <Text
                  style={[
                    styles.pillButtonText,
                    travelPace === pace && styles.pillButtonTextSelected,
                  ]}
                >
                  {pace}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Generate Button */}
        <Button
          title="Generate My Trip"
          size="lg"
          loading={isSubmitting}
          onPress={handleGenerate}
          icon={<Sparkles size={20} color="#FFFFFF" />}
          style={styles.generateButton}
        />
      </ScrollView>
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
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
  },
  headerTitle: {
    ...theme.typography.title2,
    color: theme.colors.textPrimary,
  },
  closeButton: {
    padding: 6,
  },
  scrollContent: {
    padding: theme.spacing.lg,
    paddingBottom: 40,
  },
  assistantNoteCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: theme.colors.surface,
    padding: theme.spacing.md,
    borderRadius: theme.borderRadius.xl,
    marginBottom: theme.spacing.xl,
    borderWidth: 1,
    borderColor: theme.colors.border,
    ...theme.shadows.sm,
  },
  assistantIconContainer: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: theme.colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  assistantTitle: {
    ...theme.typography.title3,
    color: theme.colors.textPrimary,
  },
  assistantSubtitle: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
    marginTop: 2,
  },
  section: {
    marginBottom: theme.spacing.xl,
  },
  sectionHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: theme.spacing.sm,
  },
  sectionLabel: {
    ...theme.typography.title3,
    color: theme.colors.textPrimary,
    marginBottom: theme.spacing.sm,
  },
  sectionValueHighlight: {
    ...theme.typography.bodyMedium,
    color: theme.colors.primary,
    fontWeight: "700",
  },
  searchContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: theme.colors.surface,
    borderWidth: 1.5,
    borderColor: theme.colors.border,
    borderRadius: theme.borderRadius.lg,
    paddingHorizontal: theme.spacing.md,
    ...theme.shadows.sm,
  },
  searchIcon: {
    marginRight: 10,
  },
  textInput: {
    flex: 1,
    paddingVertical: 14,
    ...theme.typography.body,
    color: theme.colors.textPrimary,
  },
  calendarCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.borderRadius.xl,
    padding: theme.spacing.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    ...theme.shadows.sm,
  },
  calendarHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: theme.spacing.sm,
  },
  calendarHeaderLabel: {
    ...theme.typography.title3,
    fontSize: 15,
    color: theme.colors.textPrimary,
    marginLeft: 8,
    fontWeight: "700",
  },
  dateSelectorTabs: {
    flexDirection: "row",
    backgroundColor: theme.colors.surfaceSecondary,
    borderRadius: theme.borderRadius.lg,
    padding: 3,
    marginBottom: theme.spacing.md,
  },
  dateSelectorTab: {
    flex: 1,
    paddingVertical: 8,
    alignItems: "center",
    borderRadius: theme.borderRadius.md,
  },
  dateSelectorTabActive: {
    backgroundColor: theme.colors.surface,
    ...theme.shadows.sm,
  },
  dateSelectorSubLabel: {
    ...theme.typography.micro,
    color: theme.colors.textMuted,
    marginBottom: 2,
    fontWeight: "600",
  },
  dateSelectorMainDate: {
    ...theme.typography.caption,
    color: theme.colors.textPrimary,
    fontWeight: "600",
  },
  dateSelectorMainDateActive: {
    color: theme.colors.primary,
    fontWeight: "700",
  },
  monthNavRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: theme.spacing.md,
    paddingHorizontal: 4,
  },
  monthNavBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: theme.colors.surfaceSecondary,
  },
  monthNavBtnDisabled: {
    opacity: 0.3,
  },
  monthNavTitle: {
    ...theme.typography.title2,
    fontSize: 17,
    color: theme.colors.textPrimary,
    fontWeight: "700",
  },
  weekdaysRow: {
    flexDirection: "row",
    justifyContent: "space-around",
    marginBottom: 8,
  },
  weekdayLabel: {
    width: "14.28%",
    textAlign: "center",
    ...theme.typography.micro,
    color: theme.colors.textMuted,
    fontWeight: "700",
  },
  daysGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
  },
  dayCellContainer: {
    width: "14.28%",
    height: 42,
    alignItems: "center",
    justifyContent: "center",
    marginVertical: 1,
  },
  dayPastContainer: {
    opacity: 0.35,
  },
  dayInRangeContainer: {
    backgroundColor: "#EFF6FF",
  },
  dayStartContainer: {
    backgroundColor: "#EFF6FF",
    borderTopLeftRadius: 8,
    borderBottomLeftRadius: 8,
  },
  dayEndContainer: {
    backgroundColor: "#EFF6FF",
    borderTopRightRadius: 8,
    borderBottomRightRadius: 8,
  },
  dayNumberCircle: {
    width: "100%",
    height: 38,
    alignItems: "center",
    justifyContent: "center",
  },
  dayNumberCircleSelected: {
    backgroundColor: "#2563EB",
    borderRadius: 8,
    ...theme.shadows.sm,
  },
  dayNumberText: {
    fontSize: 15,
    color: theme.colors.textPrimary,
    fontWeight: "600",
  },
  dayNumberTextInRange: {
    color: "#2563EB",
    fontWeight: "700",
  },
  dayNumberTextSelected: {
    color: "#FFFFFF",
    fontWeight: "800",
  },
  dayNumberTextPast: {
    color: "#CBD5E1",
    fontWeight: "400",
  },
  pillsRow: {
    flexDirection: "row",
    backgroundColor: theme.colors.surfaceSecondary,
    borderRadius: theme.borderRadius.full,
    padding: 4,
  },
  pillButton: {
    flex: 1,
    paddingVertical: 10,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: theme.borderRadius.full,
  },
  pillButtonSelected: {
    backgroundColor: theme.colors.primary,
    ...theme.shadows.sm,
  },
  pillButtonText: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
    fontWeight: "600",
  },
  pillButtonTextSelected: {
    color: "#FFFFFF",
    fontWeight: "700",
  },
  travelerCard: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: theme.colors.surface,
    padding: theme.spacing.md,
    borderRadius: theme.borderRadius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    ...theme.shadows.sm,
  },
  travelerInfo: {
    flexDirection: "row",
    alignItems: "center",
  },
  travelerText: {
    ...theme.typography.bodyMedium,
    color: theme.colors.textPrimary,
    marginLeft: 10,
  },
  counterRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  counterButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: theme.colors.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
  },
  counterButtonDisabled: {
    opacity: 0.4,
  },
  counterValue: {
    ...theme.typography.title3,
    marginHorizontal: 14,
    color: theme.colors.textPrimary,
  },
  chipsWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
  },
  generateButton: {
    marginTop: theme.spacing.lg,
  },
});
