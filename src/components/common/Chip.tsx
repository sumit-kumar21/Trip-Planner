import React from "react";
import { TouchableOpacity, Text, StyleSheet, ViewStyle, TextStyle } from "react-native";
import { theme } from "../../theme";

export interface ChipProps {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  icon?: React.ReactNode;
  style?: ViewStyle;
  textStyle?: TextStyle;
}

export const Chip: React.FC<ChipProps> = ({
  label,
  selected = false,
  onPress,
  icon,
  style,
  textStyle,
}) => {
  return (
    <TouchableOpacity
      activeOpacity={0.7}
      onPress={onPress}
      style={[styles.base, selected ? styles.selected : styles.unselected, style]}
    >
      {icon ? <>{icon}</> : null}
      <Text
        style={[
          styles.text,
          selected ? styles.textSelected : styles.textUnselected,
          icon ? { marginLeft: 6 } : {},
          textStyle,
        ]}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  base: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: theme.borderRadius.full,
    marginRight: 8,
    marginBottom: 8,
  },
  unselected: {
    backgroundColor: theme.colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: "transparent",
  },
  selected: {
    backgroundColor: theme.colors.primary,
    ...theme.shadows.sm,
  },
  text: {
    ...theme.typography.caption,
    fontWeight: "600",
  },
  textUnselected: {
    color: theme.colors.textSecondary,
  },
  textSelected: {
    color: "#FFFFFF",
  },
});
