import React from "react";
import { ActivityIndicator, View } from "react-native";
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { useFonts, Lora_400Regular, Lora_600SemiBold } from "@expo-google-fonts/lora";
import { Inter_400Regular, Inter_600SemiBold } from "@expo-google-fonts/inter";
import { OpenSans_400Regular, OpenSans_600SemiBold } from "@expo-google-fonts/open-sans";
import { configureNotifications } from "./src/utils/notifications";
import { ThemeProvider, useTheme } from "./src/contexts/ThemeContext";
import LibraryScreen from "./src/screens/LibraryScreen";
import ReaderScreen from "./src/screens/ReaderScreen";
import PasteScreen from "./src/screens/PasteScreen";
import SettingsScreen from "./src/screens/SettingsScreen";
import AnnotationsScreen from "./src/screens/AnnotationsScreen";
import OnboardingScreen from "./src/screens/OnboardingScreen";
import StatsScreen from "./src/screens/StatsScreen";
import { t } from "./src/utils/i18n";

const Stack = createNativeStackNavigator();

// Configure notification handler at module level
configureNotifications();

function AppNavigator() {
  const { colors, settings } = useTheme();

  // Show nothing while settings are loading
  if (!settings) {
    return (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: "#f4f9f6" }}>
        <ActivityIndicator size="large" color="#1d5c40" />
      </View>
    );
  }

  const showOnboarding = !settings.onboardingComplete;
  const lang = settings.appLanguage ?? "id";

  return (
    <NavigationContainer>
      <Stack.Navigator
        screenOptions={{
          headerStyle: { backgroundColor: colors.background },
          headerShadowVisible: false,
          headerTitleStyle: { fontSize: 16, fontWeight: "600", color: colors.text },
          headerTintColor: colors.primary,
        }}
      >
        {showOnboarding ? (
          <Stack.Screen
            name="Onboarding"
            component={OnboardingScreen}
            options={{ headerShown: false }}
          />
        ) : null}
        <Stack.Screen
          name="Library"
          component={LibraryScreen}
          options={{ headerShown: false }}
        />
        <Stack.Screen
          name="Reader"
          component={ReaderScreen}
          options={{ title: "", headerBackTitle: t("nav.library", lang) }}
        />
        <Stack.Screen
          name="Paste"
          component={PasteScreen}
          options={{ title: t("paste.new_document", lang), headerBackTitle: t("nav.library", lang) }}
        />
        <Stack.Screen
          name="Settings"
          component={SettingsScreen}
          options={{ title: t("library.settings", lang), headerBackTitle: t("nav.back", lang) }}
        />
        <Stack.Screen
          name="Annotations"
          component={AnnotationsScreen}
          options={{ title: t("annotations.title", lang), headerBackTitle: t("nav.back", lang) }}
        />
        <Stack.Screen
          name="Stats"
          component={StatsScreen}
          options={{ title: t("stats.title", lang), headerBackTitle: t("nav.back", lang) }}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

export default function App() {
  const [fontsLoaded] = useFonts({
    Lora_400Regular,
    Lora_600SemiBold,
    Inter_400Regular,
    Inter_600SemiBold,
    OpenSans_400Regular,
    OpenSans_600SemiBold,
    // eslint-disable-next-line global-require
    OpenDyslexic_400Regular: require("./assets/fonts/OpenDyslexic-Regular.otf"),
  });

  if (!fontsLoaded) {
    return (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: "#f4f9f6" }}>
        <ActivityIndicator size="large" color="#1d5c40" />
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <AppNavigator />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
