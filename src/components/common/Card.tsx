import React from "react";
import { View, StyleSheet, ViewStyle, TouchableOpacity, TouchableOpacityProps } from "react-native";
import { theme } from "../../theme";

export interface CardProps {
  children: React.ReactNode;
  style?: ViewStyle;
  onPress?: () => void;
  variant?: "elevated" | "flat" | "bordered";
}

export const Card: React.FC<CardProps> = ({ children, style, onPress, variant = "elevated" }) => {
  const getVariantStyle = () => {
    switch (variant) {
      case "flat":
        return styles.flat;
      case "bordered":
        return styles.bordered;
      case "elevated":
      default:
        return styles.elevated;
    }
  };

  if (onPress) {
    return (
      <TouchableOpacity
        activeOpacity={0.9}
        onPress={onPress}
        style={[styles.base, getVariantStyle(), style]}
      >
        {children}
      </TouchableOpacity>
    );
  }

  return <View style={[styles.base, getVariantStyle(), style]}>{children}</View>;
};

const styles = StyleSheet.create({
  base: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.borderRadius.lg,
    padding: theme.spacing.lg,
  },
  elevated: {
    ...theme.shadows.md,
  },
  flat: {
    backgroundColor: theme.colors.surfaceSecondary,
  },
  bordered: {
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
});
