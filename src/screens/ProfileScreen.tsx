import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { theme } from "../theme";
import {
  Compass,
  Globe,
  Calendar,
  ChevronRight,
  Bell,
  CreditCard,
  Settings,
  Moon,
  Languages,
  LogOut,
  Sliders,
} from "lucide-react-native";

import { useAuth } from "../services/authContext";
import { getUserStats, UserStats } from "../services/api";

export const ProfileScreen: React.FC = () => {
  const { user, signOut } = useAuth();
  const [refreshing, setRefreshing] = useState(false);
  const [userStats, setUserStats] = useState<UserStats>({
    totalTrips: 1,
    totalDays: 3,
    countriesVisited: 1,
  });

  const loadStats = async () => {
    const lookupId = user?.clerkId || user?.id;
    if (lookupId) {
      const res = await getUserStats(lookupId);
      setUserStats(res);
    }
  };

  useEffect(() => {
    loadStats();
  }, [user?.clerkId, user?.id]);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadStats();
    setRefreshing(false);
  };

  const stats = [
    { label: "Trips", value: String(userStats.totalTrips), icon: <Compass size={18} color={theme.colors.primary} /> },
    { label: "Countries", value: String(userStats.countriesVisited), icon: <Globe size={18} color={theme.colors.primary} /> },
    { label: "Days away", value: String(userStats.totalDays), icon: <Calendar size={18} color={theme.colors.primary} /> },
  ];

  const accountItems = [
    { label: "Travel preferences", icon: <Sliders size={20} color={theme.colors.textSecondary} /> },
    { label: "Notifications", icon: <Bell size={20} color={theme.colors.textSecondary} /> },
    { label: "Payment methods", icon: <CreditCard size={20} color={theme.colors.textSecondary} /> },
  ];

  const preferenceItems = [
    { label: "Settings", icon: <Settings size={20} color={theme.colors.textSecondary} /> },
    { label: "Appearance", icon: <Moon size={20} color={theme.colors.textSecondary} /> },
    { label: "Language", icon: <Languages size={20} color={theme.colors.textSecondary} /> },
  ];

  return (
    <SafeAreaView edges={["top"]} style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={theme.colors.primary}
          />
        }
      >
        <Text style={styles.screenTitle}>Profile</Text>

        {/* User Card */}
        <View style={styles.userCard}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{user?.name?.charAt(0) || "T"}</Text>
          </View>
          <View style={styles.userInfo}>
            <Text style={styles.userName}>{user?.name || "Traveler"}</Text>
            <Text style={styles.userEmail}>{user?.email || "traveler@example.com"}</Text>
          </View>
        </View>

        {/* Stats Row */}
        <View style={styles.statsCard}>
          {stats.map((stat, i) => (
            <View key={i} style={[styles.statItem, i < stats.length - 1 && styles.statBorder]}>
              <View style={styles.statIconContainer}>{stat.icon}</View>
              <Text style={styles.statValue}>{stat.value}</Text>
              <Text style={styles.statLabel}>{stat.label}</Text>
            </View>
          ))}
        </View>

        {/* Account Section */}
        <Text style={styles.sectionHeader}>Account</Text>
        <View style={styles.menuContainer}>
          {accountItems.map((item, i) => (
            <TouchableOpacity
              key={i}
              style={[styles.menuItem, i < accountItems.length - 1 && styles.menuBorder]}
            >
              <View style={styles.menuItemLeft}>
                {item.icon}
                <Text style={styles.menuItemLabel}>{item.label}</Text>
              </View>
              <ChevronRight size={18} color={theme.colors.textMuted} />
            </TouchableOpacity>
          ))}
        </View>

        {/* Preferences Section */}
        <Text style={styles.sectionHeader}>Preferences</Text>
        <View style={styles.menuContainer}>
          {preferenceItems.map((item, i) => (
            <TouchableOpacity
              key={i}
              style={[styles.menuItem, i < preferenceItems.length - 1 && styles.menuBorder]}
            >
              <View style={styles.menuItemLeft}>
                {item.icon}
                <Text style={styles.menuItemLabel}>{item.label}</Text>
              </View>
              <ChevronRight size={18} color={theme.colors.textMuted} />
            </TouchableOpacity>
          ))}
        </View>

        {/* Logout Button */}
        <TouchableOpacity style={styles.logoutButton} onPress={signOut}>
          <LogOut size={18} color={theme.colors.error} />
          <Text style={styles.logoutText}>Log Out</Text>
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
  content: {
    paddingHorizontal: theme.spacing.lg,
    paddingBottom: 40,
  },
  screenTitle: {
    ...theme.typography.title1,
    color: theme.colors.textPrimary,
    marginVertical: theme.spacing.md,
  },
  userCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: theme.colors.surface,
    padding: theme.spacing.lg,
    borderRadius: theme.borderRadius.xl,
    ...theme.shadows.sm,
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: theme.colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    ...theme.typography.title1,
    color: "#FFFFFF",
  },
  userInfo: {
    marginLeft: theme.spacing.md,
  },
  userName: {
    ...theme.typography.title2,
    color: theme.colors.textPrimary,
  },
  userEmail: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
    marginTop: 2,
  },
  statsCard: {
    flexDirection: "row",
    backgroundColor: theme.colors.surface,
    borderRadius: theme.borderRadius.xl,
    paddingVertical: theme.spacing.lg,
    marginTop: theme.spacing.md,
    ...theme.shadows.sm,
  },
  statItem: {
    flex: 1,
    alignItems: "center",
  },
  statBorder: {
    borderRightWidth: 1,
    borderRightColor: theme.colors.border,
  },
  statIconContainer: {
    marginBottom: 6,
  },
  statValue: {
    ...theme.typography.title2,
    color: theme.colors.textPrimary,
    fontWeight: "800",
  },
  statLabel: {
    ...theme.typography.micro,
    color: theme.colors.textSecondary,
    marginTop: 2,
  },
  sectionHeader: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginTop: theme.spacing.xl,
    marginBottom: theme.spacing.sm,
    fontWeight: "700",
  },
  menuContainer: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.borderRadius.xl,
    overflow: "hidden",
    ...theme.shadows.sm,
  },
  menuItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 14,
    paddingHorizontal: theme.spacing.lg,
  },
  menuBorder: {
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.borderLight,
  },
  menuItemLeft: {
    flexDirection: "row",
    alignItems: "center",
  },
  menuItemLabel: {
    ...theme.typography.bodyMedium,
    color: theme.colors.textPrimary,
    marginLeft: theme.spacing.md,
  },
  logoutButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FEE2E2",
    paddingVertical: 14,
    borderRadius: theme.borderRadius.full,
    marginTop: theme.spacing.xxl,
  },
  logoutText: {
    ...theme.typography.bodyMedium,
    color: theme.colors.error,
    fontWeight: "700",
    marginLeft: 8,
  },
});
