import React from "react";
import { View, Text, StyleSheet, ViewStyle, TextStyle } from "react-native";
import { theme } from "../../theme";

export interface BadgeProps {
  label: string;
  variant?: "primary" | "surface" | "warning" | "success" | "neutral";
  icon?: React.ReactNode;
  style?: ViewStyle;
  textStyle?: TextStyle;
}

export const Badge: React.FC<BadgeProps> = ({
  label,
  variant = "neutral",
  icon,
  style,
  textStyle,
}) => {
  const getVariantStyle = () => {
    switch (variant) {
      case "primary":
        return { bg: theme.colors.primaryLight, text: theme.colors.primary };
      case "surface":
        return { bg: "rgba(255, 255, 255, 0.9)", text: theme.colors.textPrimary };
      case "warning":
        return { bg: "#FEF3C7", text: "#D97706" };
      case "success":
        return { bg: "#D1FAE5", text: "#059669" };
      case "neutral":
      default:
        return { bg: theme.colors.surfaceSecondary, text: theme.colors.textSecondary };
    }
  };

  const currentVariant = getVariantStyle();

  return (
    <View style={[styles.base, { backgroundColor: currentVariant.bg }, style]}>
      {icon ? <View style={styles.iconContainer}>{icon}</View> : null}
      <Text style={[styles.text, { color: currentVariant.text }, textStyle]}>{label}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  base: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: theme.borderRadius.full,
    alignSelf: "flex-start",
  },
  iconContainer: {
    marginRight: 4,
  },
  text: {
    ...theme.typography.micro,
  },
});
