export const theme = {
  colors: {
    primary: "#2563EB", // Brand vibrant blue from mockups
    primaryDark: "#1D4ED8",
    primaryLight: "#EFF6FF",
    primaryBorder: "#BFDBFE",
    
    // Backgrounds
    background: "#F8FAFC",
    surface: "#FFFFFF",
    surfaceSecondary: "#F1F5F9",
    
    // Text colors
    textPrimary: "#0F172A",
    textSecondary: "#475569",
    textMuted: "#94A3B8",
    textInverse: "#FFFFFF",
    
    // Accents & status
    border: "#E2E8F0",
    borderLight: "#F1F5F9",
    success: "#10B981",
    warning: "#F59E0B",
    error: "#EF4444",
    starYellow: "#FBBF24",
    
    // Badges & chips
    chipBg: "#F1F5F9",
    chipActiveBg: "#2563EB",
    chipText: "#475569",
    chipActiveText: "#FFFFFF",
  },
  
  typography: {
    heroTitle: {
      fontSize: 26,
      fontWeight: "800" as const,
      lineHeight: 32,
      letterSpacing: -0.5,
    },
    title1: {
      fontSize: 22,
      fontWeight: "700" as const,
      lineHeight: 28,
    },
    title2: {
      fontSize: 18,
      fontWeight: "700" as const,
      lineHeight: 24,
    },
    title3: {
      fontSize: 16,
      fontWeight: "600" as const,
      lineHeight: 22,
    },
    body: {
      fontSize: 14,
      fontWeight: "400" as const,
      lineHeight: 20,
    },
    bodyMedium: {
      fontSize: 14,
      fontWeight: "500" as const,
      lineHeight: 20,
    },
    caption: {
      fontSize: 12,
      fontWeight: "500" as const,
      lineHeight: 16,
    },
    micro: {
      fontSize: 11,
      fontWeight: "600" as const,
      lineHeight: 14,
    },
  },
  
  spacing: {
    xs: 4,
    sm: 8,
    md: 12,
    lg: 16,
    xl: 20,
    xxl: 24,
    hero: 32,
  },
  
  borderRadius: {
    xs: 6,
    sm: 8,
    md: 12,
    lg: 16,
    xl: 20,
    full: 9999,
  },
  
  shadows: {
    sm: {
      shadowColor: "#0F172A",
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.05,
      shadowRadius: 3,
      elevation: 2,
    },
    md: {
      shadowColor: "#0F172A",
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.08,
      shadowRadius: 8,
      elevation: 4,
    },
    lg: {
      shadowColor: "#0F172A",
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.12,
      shadowRadius: 16,
      elevation: 8,
    },
  },
};
