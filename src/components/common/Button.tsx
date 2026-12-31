import React from "react";
import {
  TouchableOpacity,
  Text,
  StyleSheet,
  ActivityIndicator,
  ViewStyle,
  TextStyle,
  TouchableOpacityProps,
} from "react-native";
import { theme } from "../../theme";

export interface ButtonProps extends TouchableOpacityProps {
  title: string;
  variant?: "primary" | "secondary" | "outline" | "white";
  size?: "sm" | "md" | "lg";
  loading?: boolean;
  icon?: React.ReactNode;
  style?: ViewStyle;
  textStyle?: TextStyle;
}

export const Button: React.FC<ButtonProps> = ({
  title,
  variant = "primary",
  size = "md",
  loading = false,
  icon,
  style,
  textStyle,
  disabled,
  ...props
}) => {
  const getContainerStyle = () => {
    switch (variant) {
      case "secondary":
        return styles.secondaryContainer;
      case "outline":
        return styles.outlineContainer;
      case "white":
        return styles.whiteContainer;
      case "primary":
      default:
        return styles.primaryContainer;
    }
  };

  const getTextStyle = () => {
    switch (variant) {
      case "secondary":
        return styles.secondaryText;
      case "outline":
        return styles.outlineText;
      case "white":
        return styles.whiteText;
      case "primary":
      default:
        return styles.primaryText;
    }
  };

  const getSizeStyle = () => {
    switch (size) {
      case "sm":
        return styles.sizeSm;
      case "lg":
        return styles.sizeLg;
      case "md":
      default:
        return styles.sizeMd;
    }
  };

  return (
    <TouchableOpacity
      activeOpacity={0.8}
      disabled={disabled || loading}
      style={[styles.base, getContainerStyle(), getSizeStyle(), disabled && styles.disabled, style]}
      {...props}
    >
      {loading ? (
        <ActivityIndicator color={variant === "white" ? theme.colors.primary : "#FFFFFF"} size="small" />
      ) : (
        <>
          {icon ? <>{icon}</> : null}
          <Text style={[styles.baseText, getTextStyle(), textStyle, icon ? { marginLeft: 8 } : {}]}>
            {title}
          </Text>
        </>
      )}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  base: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: theme.borderRadius.full,
  },
  baseText: {
    ...theme.typography.title3,
    textAlign: "center",
  },
  sizeSm: {
    paddingVertical: 8,
    paddingHorizontal: 16,
  },
  sizeMd: {
    paddingVertical: 14,
    paddingHorizontal: 24,
  },
  sizeLg: {
    paddingVertical: 18,
    paddingHorizontal: 28,
  },
  primaryContainer: {
    backgroundColor: theme.colors.primary,
    ...theme.shadows.md,
  },
  primaryText: {
    color: "#FFFFFF",
  },
  secondaryContainer: {
    backgroundColor: theme.colors.primaryLight,
  },
  secondaryText: {
    color: theme.colors.primary,
  },
  outlineContainer: {
    backgroundColor: "transparent",
    borderWidth: 1.5,
    borderColor: theme.colors.border,
  },
  outlineText: {
    color: theme.colors.textPrimary,
  },
  whiteContainer: {
    backgroundColor: "#FFFFFF",
    ...theme.shadows.sm,
  },
  whiteText: {
    color: theme.colors.primary,
    fontWeight: "700",
  },
  disabled: {
    opacity: 0.5,
  },
});
