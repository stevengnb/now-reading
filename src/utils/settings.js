import AsyncStorage from "@react-native-async-storage/async-storage";

const SETTINGS_KEY = "app_settings";

const DEFAULTS = {
  // Appearance
  theme: "light", // "light" | "dark" | "sepia" | "highContrast"
  fontFamily: "lora", // "lora" | "inter" | "openSans" | "openDyslexic" | "system"
  fontSize: 22,
  lineSpacingMultiplier: 1.55,

  // Reader
  hapticsEnabled: true,
  autoAdvanceEnabled: false,
  autoAdvanceSeconds: 5,
  keepScreenAwake: true,

  // TTS
  ttsLanguage: "id-ID",
  ttsRate: 1.0,
  ttsAutoRead: false,

  // Notifications
  dailyReminderEnabled: false,
  dailyReminderHour: 19, // 7 PM
  dailyReminderMinute: 0,
  streakReminderEnabled: false,
  streakReminderHour: 20, // 8 PM
  streakReminderMinute: 0,

  // Stats
  dailyGoalSentences: 50,

  // Onboarding
  onboardingComplete: false,

  // App language
  appLanguage: "id", // "id" | "en"
};

let cachedSettings = null;

export function getDefaults() {
  return { ...DEFAULTS };
}

export async function getSettings() {
  if (cachedSettings) return { ...cachedSettings };
  try {
    const json = await AsyncStorage.getItem(SETTINGS_KEY);
    const stored = json ? JSON.parse(json) : {};
    cachedSettings = { ...DEFAULTS, ...stored };
    return { ...cachedSettings };
  } catch {
    cachedSettings = { ...DEFAULTS };
    return { ...cachedSettings };
  }
}

export async function updateSettings(partial) {
  const current = await getSettings();
  const updated = { ...current, ...partial };
  cachedSettings = updated;
  try {
    await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(updated));
  } catch (err) {
    if (__DEV__) console.error("[settings] updateSettings failed:", err);
  }
  return updated;
}

export async function getSetting(key) {
  const settings = await getSettings();
  return settings[key];
}

export async function resetSettings() {
  cachedSettings = { ...DEFAULTS };
  try {
    await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(DEFAULTS));
  } catch (err) {
    if (__DEV__) console.error("[settings] resetSettings failed:", err);
  }
  return { ...DEFAULTS };
}
