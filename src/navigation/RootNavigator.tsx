import React from "react";
import { View, ActivityIndicator } from "react-native";
import { NavigationContainer, createNavigationContainerRef } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { BottomTabNavigator } from "./BottomTabNavigator";
import { TripDetailsScreen } from "../screens/TripDetailsScreen";
import { PlanTripModal } from "../screens/PlanTripModal";
import { GeneratingTripScreen } from "../screens/GeneratingTripScreen";
import { AuthScreen } from "../screens/AuthScreen";
import { useAuth } from "../services/authContext";
import { navigationIntegration } from "../services/sentry";
import { theme } from "../theme";

export type RootStackParamList = {
  Auth: undefined;
  MainTabs: undefined;
  TripDetails: { id: string; title?: string };
  PlanTripModal: { destination?: string } | undefined;
  GeneratingTrip: { tripId: string; destination: string; durationDays: number };
};

const Stack = createNativeStackNavigator<RootStackParamList>();
const navigationRef = createNavigationContainerRef<RootStackParamList>();

export const RootNavigator: React.FC = () => {
  const { isAuthenticated, isInitialLoading } = useAuth();

  if (isInitialLoading) {
    return (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: theme.colors.background }}>
        <ActivityIndicator size="large" color={theme.colors.primary} />
      </View>
    );
  }

  return (
    <NavigationContainer
      ref={navigationRef}
      onReady={() => {
        navigationIntegration.registerNavigationContainer(navigationRef);
      }}
    >
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {!isAuthenticated ? (
          <Stack.Screen name="Auth" component={AuthScreen} />
        ) : (
          <>
            <Stack.Screen name="MainTabs" component={BottomTabNavigator} />
            <Stack.Screen
              name="TripDetails"
              component={TripDetailsScreen}
              options={{ animation: "slide_from_right" }}
            />
            <Stack.Screen
              name="PlanTripModal"
              component={PlanTripModal}
              options={{
                presentation: "modal",
                animation: "slide_from_bottom",
              }}
            />
            <Stack.Screen
              name="GeneratingTrip"
              component={GeneratingTripScreen}
              options={{
                animation: "fade",
                gestureEnabled: false,
              }}
            />
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
};
