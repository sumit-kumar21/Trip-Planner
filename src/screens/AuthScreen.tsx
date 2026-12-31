import React from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ImageBackground,
  StatusBar,
  Dimensions,
  ActivityIndicator,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path, Defs, LinearGradient, Stop, Rect } from "react-native-svg";
import { useAuth } from "../services/authContext";

const { width } = Dimensions.get("window");

const GoogleIcon: React.FC<{ size?: number }> = ({ size = 20 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    <Path
      fill="#4285F4"
      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.66-5.17 3.66-9.17z"
    />
    <Path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.33 24 12 24z"
    />
    <Path
      fill="#FBBC05"
      d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.14-1.55.38-2.27V6.58H1.25C.45 8.18 0 9.98 0 12s.45 3.82 1.25 5.42l4.03-3.15z"
    />
    <Path
      fill="#EA4335"
      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.33 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z"
    />
  </Svg>
);

const AppleIcon: React.FC<{ size?: number }> = ({ size = 20 }) => (
  <Svg width={size} height={size} viewBox="0 0 170 170">
    <Path
      fill="#000000"
      d="M150.37 130.25c-2.45 5.66-5.35 10.87-8.71 15.66-4.58 6.53-8.33 11.05-11.22 13.56-4.48 4.12-9.28 6.23-14.42 6.35-3.69 0-8.14-1.05-13.32-3.18-5.19-2.12-9.97-3.17-14.34-3.17-4.58 0-9.49 1.05-14.75 3.17-5.26 2.13-9.5 3.24-12.74 3.35-4.35.13-9.16-1.9-14.42-6.08-3.7-3.04-7.58-7.7-11.64-13.97-5.87-9.03-10.46-19.16-13.77-30.39-3.3-11.22-4.96-22.18-4.96-32.88 0-14.88 3.73-27.18 11.19-36.88 7.46-9.7 16.9-14.67 28.32-14.92 5.09 0 10.45 1.25 16.08 3.76 5.63 2.51 9.53 3.82 11.71 3.93 1.94-.11 5.97-1.46 12.09-4.04 6.12-2.58 11.53-3.76 16.23-3.54 13.31.63 24.16 5.48 32.54 14.54-11.6 7.02-17.3 16.71-17.09 29.07.21 10.02 4.09 18.42 11.64 25.19 7.55 6.77 16.77 10.59 27.66 11.46-2.56 7.63-5.71 15.22-9.45 22.77zM119.22 33.15c0-7.23 2.65-13.99 7.95-20.28 5.3-6.29 11.83-10.27 19.59-11.94.97 7.02-.91 13.91-5.63 20.67-4.73 6.76-11.08 10.74-19.06 11.94-.43-.13-1.42-.2-2.85-.39z"
    />
  </Svg>
);

export const AuthScreen: React.FC = () => {
  const insets = useSafeAreaInsets();
  const { signInWithGoogle, signInWithApple, isAuthenticating } = useAuth();

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />

      {/* Full Background Image */}
      <ImageBackground
        source={require("../assets/images/auth-bg.png")}
        style={StyleSheet.absoluteFill}
        resizeMode="cover"
      >
        {/* Cinematic Linear Gradient for Readability */}
        <Svg height="100%" width="100%" style={StyleSheet.absoluteFill}>
          <Defs>
            <LinearGradient id="authVignette" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0%" stopColor="#000000" stopOpacity="0.15" />
              <Stop offset="35%" stopColor="#000000" stopOpacity="0.0" />
              <Stop offset="55%" stopColor="#000000" stopOpacity="0.1" />
              <Stop offset="75%" stopColor="#05192D" stopOpacity="0.45" />
              <Stop offset="100%" stopColor="#020C17" stopOpacity="0.75" />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#authVignette)" />
        </Svg>
      </ImageBackground>

      {/* Foreground Content */}
      <View
        style={[
          styles.contentWrapper,
          {
            paddingTop: insets.top + 20,
            paddingBottom: Math.max(insets.bottom + 16, 28),
          },
        ]}
      >
        {/* Top Spacer - lets background shine */}
        <View style={styles.topSpacer} />

        {/* Bottom Card / Content Section */}
        <View style={styles.bottomSection}>
          {/* Main Title */}
          <Text style={styles.headingTitle}>
            Your next{"\n"}adventure starts here
          </Text>

          {/* Buttons */}
          <View style={styles.buttonsContainer}>
            {/* Continue with Google */}
            <TouchableOpacity
              activeOpacity={0.88}
              disabled={isAuthenticating}
              style={styles.pillButton}
              onPress={signInWithGoogle}
            >
              <View style={styles.iconContainer}>
                <GoogleIcon size={20} />
              </View>
              <Text style={styles.buttonText}>Continue with Google</Text>
            </TouchableOpacity>

            {/* Continue with Apple */}
            <TouchableOpacity
              activeOpacity={0.88}
              disabled={isAuthenticating}
              style={styles.pillButton}
              onPress={signInWithApple}
            >
              <View style={styles.iconContainer}>
                <AppleIcon size={20} />
              </View>
              <Text style={styles.buttonText}>Continue with Apple</Text>
            </TouchableOpacity>
          </View>

          {/* Footer Terms & Policy */}
          <View style={styles.termsContainer}>
            <Text style={styles.termsText}>
              By continuing, you agree to our{"\n"}Terms of Service and Privacy Policy
            </Text>
          </View>
        </View>
      </View>

      {/* Seamless Transition Loading Overlay */}
      {isAuthenticating && (
        <View style={styles.loadingOverlay}>
          <ActivityIndicator size="large" color="#FFFFFF" />
          <Text style={styles.loadingOverlayText}>Signing you in...</Text>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#000000",
  },
  contentWrapper: {
    flex: 1,
    justifyContent: "space-between",
    paddingHorizontal: 26,
  },
  topSpacer: {
    flex: 1,
  },
  bottomSection: {
    width: "100%",
    alignItems: "center",
  },
  headingTitle: {
    fontSize: width < 380 ? 28 : 32,
    fontWeight: "700",
    color: "#FFFFFF",
    textAlign: "center",
    lineHeight: width < 380 ? 36 : 40,
    letterSpacing: -0.3,
    marginBottom: 28,
    textShadowColor: "rgba(0, 0, 0, 0.4)",
    textShadowOffset: { width: 0, height: 1.5 },
    textShadowRadius: 5,
  },
  buttonsContainer: {
    width: "100%",
    gap: 12,
  },
  pillButton: {
    width: "100%",
    height: 52,
    borderRadius: 26,
    backgroundColor: "#FFFFFF",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "rgba(0, 0, 0, 0.05)",
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.12,
    shadowRadius: 6,
    elevation: 3,
  },
  iconContainer: {
    marginRight: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonText: {
    fontSize: 15.5,
    fontWeight: "600",
    color: "#1E293B",
    letterSpacing: -0.1,
  },
  termsContainer: {
    marginTop: 22,
    marginBottom: 8,
    alignItems: "center",
  },
  termsText: {
    fontSize: 11.5,
    color: "rgba(255, 255, 255, 0.82)",
    textAlign: "center",
    lineHeight: 17,
    fontWeight: "400",
    textShadowColor: "rgba(0, 0, 0, 0.35)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(2, 12, 23, 0.7)",
    justifyContent: "center",
    alignItems: "center",
    zIndex: 999,
  },
  loadingOverlayText: {
    marginTop: 14,
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "600",
    letterSpacing: -0.2,
  },
});
