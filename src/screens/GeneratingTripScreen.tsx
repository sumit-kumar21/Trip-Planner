import React, { useState, useEffect } from "react";
import { View, Text, StyleSheet, Image, Dimensions, Animated, Easing } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Search, Map as MapIcon, Sparkles } from "lucide-react-native";
import { API_BASE_URL } from "../services/api";
import { logger } from "../services/sentry";

const { width } = Dimensions.get("window");
const PLANNING_MAP_IMAGE = require("../assets/images/planning-map.png");

const STEPS = [
  {
    key: "places",
    label: "Discovering\nplaces",
    messages: [
      "Scouting the best neighborhoods...",
      "Finding must-see landmarks & hidden gems...",
    ],
  },
  {
    key: "itinerary",
    label: "Organizing\nitinerary",
    messages: [
      "Crafting your day-by-day schedule...",
      "Balancing travel times & local dining...",
    ],
  },
  {
    key: "recommendations",
    label: "Finalizing\nrecommendations",
    messages: [
      "Polishing map pins & budget estimates...",
      "Putting the finishing touches on your trip...",
    ],
  },
];

export const GeneratingTripScreen: React.FC<{ navigation: any; route: any }> = ({
  navigation,
  route,
}) => {
  const { tripId, destination = "Tokyo, Japan", durationDays = 4 } = route.params || {};

  const [activeStep, setActiveStep] = useState(0);
  const [subMessageIndex, setSubMessageIndex] = useState(0);
  const [pulseAnim] = useState(() => new Animated.Value(1));

  // Subtle breathing pulse on the active step ring
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.06,
          duration: 900,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 900,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulseAnim]);

  // Advance progress steps smoothly while backend generates
  useEffect(() => {
    const stepTimer1 = setTimeout(() => setActiveStep(1), 4000);
    const stepTimer2 = setTimeout(() => setActiveStep(2), 8500);

    const subInterval = setInterval(() => {
      setSubMessageIndex((prev) => (prev + 1) % 2);
    }, 2500);

    return () => {
      clearTimeout(stepTimer1);
      clearTimeout(stepTimer2);
      clearInterval(subInterval);
    };
  }, []);

  // Poll backend status
  useEffect(() => {
    let isMounted = true;
    let pollCount = 0;
    const pollStartedAt = Date.now();

    const checkStatus = async () => {
      try {
        pollCount++;
        const res = await fetch(`${API_BASE_URL}/api/trips/${tripId}/status`);
        if (res.ok) {
          const data = await res.json();
          if (data.status === "completed" || data.status === "failed") {
            const logFn = data.status === "failed" ? logger.error : logger.info;
            logFn("Trip generation polling finished", {
              trip_id: tripId,
              destination,
              duration_days: durationDays,
              status: data.status,
              poll_count: pollCount,
              wait_duration_ms: Date.now() - pollStartedAt,
            });
            if (isMounted) {
              setActiveStep(2);
              navigation.replace("TripDetails", {
                id: tripId,
                title: `${durationDays} Days in ${destination}`,
              });
            }
            return;
          }
        }
      } catch (err: any) {
        logger.warn("Trip status poll error", {
          trip_id: tripId,
          poll_count: pollCount,
          error_message: err?.message || "Network error",
        });
      }

      // Wait up to ~40 seconds for Gemini + DB persistence before falling through
      if (pollCount >= 20) {
        logger.warn("Trip generation polling timed out", {
          trip_id: tripId,
          destination,
          duration_days: durationDays,
          poll_count: pollCount,
          wait_duration_ms: Date.now() - pollStartedAt,
        });
        if (isMounted) {
          navigation.replace("TripDetails", {
            id: tripId,
            title: `${durationDays} Days in ${destination}`,
          });
        }
        return;
      }

      if (isMounted) {
        setTimeout(checkStatus, 2000);
      }
    };

    const timer = setTimeout(checkStatus, 1500);
    return () => {
      isMounted = false;
      clearTimeout(timer);
    };
  }, [tripId, destination, durationDays, navigation]);

  const currentStep = STEPS[activeStep] || STEPS[0];
  const statusMessage = currentStep.messages[subMessageIndex % currentStep.messages.length];

  const renderStepIcon = (index: number, isActive: boolean, isDone: boolean) => {
    const color = isActive ? "#FFFFFF" : isDone ? "#3B82F6" : "#9CA3AF";
    if (index === 0) return <Search size={20} color={color} strokeWidth={2.2} />;
    if (index === 1) return <MapIcon size={20} color={color} strokeWidth={1.9} />;
    return <Sparkles size={20} color={color} strokeWidth={1.9} />;
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.container}>
        {/* 3D Map & Pin Illustration */}
        <Image
          source={PLANNING_MAP_IMAGE}
          style={styles.illustration}
          resizeMode="contain"
        />

        {/* Title & Subtitle */}
        <Text style={styles.title}>Planning your trip</Text>
        <Text style={styles.subtitle}>
          {durationDays} {durationDays === 1 ? "day" : "days"} in {destination}
        </Text>

        {/* 3-Step Progress Indicator */}
        <View style={styles.stepperWrapper}>
          <View
            style={[
              styles.connectorLine,
              styles.connectorLineLeft,
              activeStep >= 1 && styles.connectorLineActive,
            ]}
          />
          <View
            style={[
              styles.connectorLine,
              styles.connectorLineRight,
              activeStep >= 2 && styles.connectorLineActive,
            ]}
          />

          <View style={styles.stepsRow}>
            {STEPS.map((step, index) => {
              const isActive = index === activeStep;
              const isDone = index < activeStep;
              return (
                <View key={step.key} style={styles.stepColumn}>
                  <Animated.View
                    style={[
                      styles.stepOuterRing,
                      isActive && styles.stepOuterRingActive,
                      isActive && { transform: [{ scale: pulseAnim }] },
                    ]}
                  >
                    <View
                      style={[
                        styles.stepCircle,
                        isActive && styles.stepCircleActive,
                        isDone && styles.stepCircleDone,
                      ]}
                    >
                      {renderStepIcon(index, isActive, isDone)}
                    </View>
                  </Animated.View>
                  <Text
                    style={[
                      styles.stepLabel,
                      isActive && styles.stepLabelActive,
                    ]}
                  >
                    {step.label}
                  </Text>
                </View>
              );
            })}
          </View>
        </View>

        {/* Bottom Rotating Status Text */}
        <Text style={styles.statusText}>{statusMessage}</Text>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
    paddingBottom: 24,
    backgroundColor: "#FFFFFF",
  },
  illustration: {
    width: Math.min(width * 0.52, 206),
    height: Math.min(width * 0.37, 148),
    marginBottom: 14,
  },
  title: {
    fontSize: 22,
    fontWeight: "700",
    color: "#1F2937",
    letterSpacing: -0.3,
    textAlign: "center",
  },
  subtitle: {
    fontSize: 14.5,
    fontWeight: "400",
    color: "#6B7280",
    marginTop: 6,
    marginBottom: 28,
    textAlign: "center",
  },
  stepperWrapper: {
    width: Math.min(width - 40, 306),
    position: "relative",
    alignItems: "center",
  },
  connectorLine: {
    position: "absolute",
    top: 26,
    width: 22,
    height: 1.5,
    backgroundColor: "#E5E7EB",
  },
  connectorLineLeft: {
    left: "33.33%",
    marginLeft: -11,
  },
  connectorLineRight: {
    left: "66.67%",
    marginLeft: -11,
  },
  connectorLineActive: {
    backgroundColor: "#93C5FD",
  },
  stepsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    width: "100%",
  },
  stepColumn: {
    flex: 1,
    alignItems: "center",
  },
  stepOuterRing: {
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "transparent",
  },
  stepOuterRingActive: {
    backgroundColor: "#E4EEFC",
  },
  stepCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#F5F6F8",
    alignItems: "center",
    justifyContent: "center",
  },
  stepCircleActive: {
    backgroundColor: "#4285F4",
  },
  stepCircleDone: {
    backgroundColor: "#EFF6FF",
  },
  stepLabel: {
    marginTop: 8,
    fontSize: 11.5,
    lineHeight: 15,
    fontWeight: "400",
    color: "#6B7280",
    textAlign: "center",
  },
  stepLabelActive: {
    fontWeight: "700",
    color: "#18181B",
  },
  statusText: {
    marginTop: 30,
    fontSize: 14,
    fontWeight: "500",
    color: "#3B82F6",
    textAlign: "center",
  },
});
