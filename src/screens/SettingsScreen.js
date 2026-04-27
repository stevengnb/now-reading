import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  Switch,
  StyleSheet,
  Alert,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as DocumentPicker from "expo-document-picker";
import { useTheme } from "../contexts/ThemeContext";
import { resetSettings } from "../utils/settings";
import { getStats, resetStats, getTodaySentences } from "../utils/stats";
import { exportLibrary, importLibrary } from "../utils/backup";
import { t } from "../utils/i18n";
import {
  scheduleDailyReminder,
  cancelDailyReminder,
  scheduleStreakReminder,
  cancelStreakReminder,
} from "../utils/notifications";

const THEME_KEYS = ["light", "dark", "sepia", "highContrast"];
const THEME_COLORS = { light: "#2C3E6B", dark: "#4A6CF7", sepia: "#8B6914", highContrast: "#000000" };
const FONT_OPTIONS = [
  { key: "lora", label: "font.lora" },
  { key: "inter", label: "font.inter" },
  { key: "openSans", label: "font.openSans" },
  { key: "openDyslexic", label: "font.openDyslexic" },
  { key: "system", label: "font.system" },
];
const TTS_LANGUAGES = [
  { key: "id-ID", label: "lang.id-ID" },
  { key: "en-US", label: "lang.en-US" },
];
const APP_LANGUAGES = [
  { key: "id", label: "lang.id" },
  { key: "en", label: "lang.en" },
];

export default function SettingsScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const { colors, settings, updateSetting } = useTheme();
  const lang = settings?.appLanguage ?? "id";
  const [stats, setStats] = useState(null);

  useEffect(() => {
    navigation.setOptions({ title: t("library.settings", lang) });
    getStats().then(setStats);
  }, [navigation, lang]);

  if (!settings) return null;

  async function handleExport() {
    try {
      await exportLibrary();
    } catch (err) {
      Alert.alert(t("settings.export_error", lang), err.message);
    }
  }

  async function handleImport() {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ["application/json"],
        copyToCacheDirectory: true,
      });
      if (result.canceled) return;
      const file = result.assets[0];
      const { documentCount } = await importLibrary(file.uri);
      Alert.alert(
        t("settings.import_complete", lang),
        t("settings.import_count", lang, { count: documentCount })
      );
    } catch (err) {
      Alert.alert(t("settings.import_error", lang), err.message);
    }
  }

  function handleResetSettings() {
    Alert.alert(t("settings.reset_settings_title", lang), t("settings.reset_settings_msg", lang), [
      { text: t("common.cancel", lang), style: "cancel" },
      {
        text: t("common.reset", lang),
        style: "destructive",
        onPress: async () => {
          await resetSettings();
          await updateSetting({});
        },
      },
    ]);
  }

  function handleResetStats() {
    Alert.alert(t("settings.reset_stats_title", lang), t("settings.reset_stats_msg", lang), [
      { text: t("common.cancel", lang), style: "cancel" },
      {
        text: t("common.reset", lang),
        style: "destructive",
        onPress: async () => {
          await resetStats();
          setStats(await getStats());
        },
      },
    ]);
  }

  async function handleDailyReminderToggle(val) {
    await updateSetting({ dailyReminderEnabled: val });
    if (val) {
      await scheduleDailyReminder(
        settings.dailyReminderHour,
        settings.dailyReminderMinute,
        t("notification.daily_title", lang),
        t("notification.daily_body", lang)
      );
    } else {
      await cancelDailyReminder();
    }
  }

  async function handleStreakReminderToggle(val) {
    await updateSetting({ streakReminderEnabled: val });
    if (val) {
      await scheduleStreakReminder(
        settings.streakReminderHour,
        settings.streakReminderMinute,
        t("notification.streak_title", lang),
        t("notification.streak_body", lang, { count: stats?.currentStreak ?? 0 })
      );
    } else {
      await cancelStreakReminder();
    }
  }

  async function handleReminderTimeChange(key, hourKey, minuteKey, delta) {
    const currentHour = settings[hourKey];
    const currentMinute = settings[minuteKey];
    let totalMinutes = currentHour * 60 + currentMinute + (delta * 30);
    totalMinutes = ((totalMinutes % 1440) + 1440) % 1440;
    const newHour = Math.floor(totalMinutes / 60);
    const newMinute = totalMinutes % 60;
    await updateSetting({ [hourKey]: newHour, [minuteKey]: newMinute });

    // Reschedule if enabled
    if (key === "daily" && settings.dailyReminderEnabled) {
      await scheduleDailyReminder(
        newHour,
        newMinute,
        t("notification.daily_title", lang),
        t("notification.daily_body", lang)
      );
    } else if (key === "streak" && settings.streakReminderEnabled) {
      await scheduleStreakReminder(
        newHour,
        newMinute,
        t("notification.streak_title", lang),
        t("notification.streak_body", lang, { count: stats?.currentStreak ?? 0 })
      );
    }
  }

  function formatTime(hour, minute) {
    return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
  }

  const todaySentences = stats ? getTodaySentences(stats) : 0;

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}
    >
      {/* APP LANGUAGE */}
      <Text style={[styles.sectionHeader, { color: colors.textSecondary }]}>
        {t("settings.language_section", lang)}
      </Text>

      <View style={[styles.group, { backgroundColor: colors.surface }]}>
        <View style={[styles.row, { paddingBottom: 0 }]}>
          <Text style={[styles.rowLabel, { color: colors.text }]}>
            {t("settings.app_language", lang)}
          </Text>
        </View>
        <View style={styles.chipRow}>
          {APP_LANGUAGES.map((opt) => {
            const isActive = settings.appLanguage === opt.key;
            return (
              <TouchableOpacity
                key={opt.key}
                style={[
                  styles.chip,
                  { backgroundColor: isActive ? colors.primary : colors.controlBg },
                ]}
                onPress={() => updateSetting({ appLanguage: opt.key })}
                activeOpacity={0.65}
                accessibilityRole="button"
                accessibilityLabel={`${t(opt.label, lang)}${isActive ? ", selected" : ""}`}
                accessibilityState={{ selected: isActive }}
              >
                <Text
                  style={[
                    styles.chipText,
                    { color: isActive ? colors.onPrimary : colors.textSecondary },
                  ]}
                >
                  {t(opt.label, lang)}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* APPEARANCE */}
      <Text style={[styles.sectionHeader, { color: colors.textSecondary }]}>
        {t("settings.appearance", lang)}
      </Text>

      <View style={[styles.group, { backgroundColor: colors.surface }]}>
        {/* Theme */}
        <View style={[styles.row, { paddingBottom: 0 }]}>
          <Text style={[styles.rowLabel, { color: colors.text }]}>
            {t("settings.theme", lang)}
          </Text>
        </View>
        <View style={styles.gridRow}>
          {THEME_KEYS.map((key) => {
            const isActive = settings.theme === key;
            return (
              <TouchableOpacity
                key={key}
                style={[
                  styles.gridCard,
                  { backgroundColor: isActive ? colors.primaryContainer : colors.controlBg },
                  isActive && { borderColor: colors.primary },
                ]}
                onPress={() => updateSetting({ theme: key })}
                activeOpacity={0.65}
                accessibilityRole="button"
                accessibilityLabel={`${t(`theme.${key}`, lang)}${isActive ? ", selected" : ""}`}
                accessibilityState={{ selected: isActive }}
              >
                <View style={[styles.gridCardDot, { backgroundColor: THEME_COLORS[key] }]} />
                <Text style={[styles.gridCardLabel, { color: isActive ? colors.primary : colors.textSecondary }]}>
                  {t(`theme.${key}`, lang)}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <View style={[styles.divider, { backgroundColor: colors.disabled }]} />

        {/* Font family */}
        <View style={[styles.row, { paddingBottom: 0 }]}>
          <Text style={[styles.rowLabel, { color: colors.text }]}>
            {t("settings.font", lang)}
          </Text>
        </View>
        <View style={styles.gridRow}>
          {FONT_OPTIONS.map((opt) => {
            const isActive = settings.fontFamily === opt.key;
            return (
              <TouchableOpacity
                key={opt.key}
                style={[
                  styles.gridCard,
                  { backgroundColor: isActive ? colors.primaryContainer : colors.controlBg },
                  isActive && { borderColor: colors.primary },
                ]}
                onPress={() => updateSetting({ fontFamily: opt.key })}
                activeOpacity={0.65}
                accessibilityRole="button"
                accessibilityLabel={`${t(opt.label, lang)}${isActive ? ", selected" : ""}`}
                accessibilityState={{ selected: isActive }}
              >
                <Text style={[styles.gridCardPreview, { color: isActive ? colors.primary : colors.text }]}>Aa</Text>
                <Text style={[styles.gridCardLabel, { color: isActive ? colors.primary : colors.textSecondary }]}>
                  {t(opt.label, lang)}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <View style={[styles.divider, { backgroundColor: colors.disabled }]} />

        {/* Font size */}
        <View style={styles.row}>
          <Text style={[styles.rowLabel, { color: colors.text }]}>
            {t("settings.font_size", lang)}
          </Text>
          <View style={styles.stepper}>
            <TouchableOpacity
              style={[styles.stepBtn, { backgroundColor: colors.controlBg }]}
              onPress={() => updateSetting({ fontSize: Math.max(14, settings.fontSize - 2) })}
              activeOpacity={0.65}
              accessibilityRole="button"
              accessibilityLabel={t("settings.decrease", lang, { name: t("settings.font_size", lang) })}
            >
              <Text style={[styles.stepBtnText, { color: colors.text }]}>-</Text>
            </TouchableOpacity>
            <Text style={[styles.stepValue, { color: colors.text }]}>{settings.fontSize} sp</Text>
            <TouchableOpacity
              style={[styles.stepBtn, { backgroundColor: colors.controlBg }]}
              onPress={() => updateSetting({ fontSize: Math.min(48, settings.fontSize + 2) })}
              activeOpacity={0.65}
              accessibilityRole="button"
              accessibilityLabel={t("settings.increase", lang, { name: t("settings.font_size", lang) })}
            >
              <Text style={[styles.stepBtnText, { color: colors.text }]}>+</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={[styles.divider, { backgroundColor: colors.disabled }]} />

        {/* Line spacing */}
        <View style={styles.row}>
          <Text style={[styles.rowLabel, { color: colors.text }]}>
            {t("settings.line_spacing", lang)}
          </Text>
          <View style={styles.stepper}>
            <TouchableOpacity
              style={[styles.stepBtn, { backgroundColor: colors.controlBg }]}
              onPress={() =>
                updateSetting({
                  lineSpacingMultiplier: Math.max(1.0, Math.round((settings.lineSpacingMultiplier - 0.1) * 10) / 10),
                })
              }
              activeOpacity={0.65}
              accessibilityRole="button"
              accessibilityLabel={t("settings.decrease", lang, { name: t("settings.line_spacing", lang) })}
            >
              <Text style={[styles.stepBtnText, { color: colors.text }]}>-</Text>
            </TouchableOpacity>
            <Text style={[styles.stepValue, { color: colors.text }]}>
              {settings.lineSpacingMultiplier.toFixed(1)}×
            </Text>
            <TouchableOpacity
              style={[styles.stepBtn, { backgroundColor: colors.controlBg }]}
              onPress={() =>
                updateSetting({
                  lineSpacingMultiplier: Math.min(2.5, Math.round((settings.lineSpacingMultiplier + 0.1) * 10) / 10),
                })
              }
              activeOpacity={0.65}
              accessibilityRole="button"
              accessibilityLabel={t("settings.increase", lang, { name: t("settings.line_spacing", lang) })}
            >
              <Text style={[styles.stepBtnText, { color: colors.text }]}>+</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>

      {/* READER */}
      <Text style={[styles.sectionHeader, { color: colors.textSecondary }]}>
        {t("settings.reader", lang)}
      </Text>

      <View style={[styles.group, { backgroundColor: colors.surface }]}>
        <View style={styles.row}>
          <Text style={[styles.rowLabel, { color: colors.text }]}>
            {t("settings.haptics", lang)}
          </Text>
          <Switch
            value={settings.hapticsEnabled}
            onValueChange={(val) => updateSetting({ hapticsEnabled: val })}
            trackColor={{ false: colors.disabled, true: colors.primaryContainer }}
            thumbColor={settings.hapticsEnabled ? colors.primary : colors.textHint}
            accessibilityRole="switch"
            accessibilityLabel={t("settings.haptics", lang)}
            accessibilityState={{ checked: settings.hapticsEnabled }}
          />
        </View>

        <View style={[styles.divider, { backgroundColor: colors.disabled }]} />

        <View style={styles.row}>
          <Text style={[styles.rowLabel, { color: colors.text }]}>
            {t("settings.keep_awake", lang)}
          </Text>
          <Switch
            value={settings.keepScreenAwake}
            onValueChange={(val) => updateSetting({ keepScreenAwake: val })}
            trackColor={{ false: colors.disabled, true: colors.primaryContainer }}
            thumbColor={settings.keepScreenAwake ? colors.primary : colors.textHint}
            accessibilityRole="switch"
            accessibilityLabel={t("settings.keep_awake", lang)}
            accessibilityState={{ checked: settings.keepScreenAwake }}
          />
        </View>

        <View style={[styles.divider, { backgroundColor: colors.disabled }]} />

        <View style={styles.row}>
          <Text style={[styles.rowLabel, { color: colors.text }]}>
            {t("settings.auto_advance", lang)}
          </Text>
          <Switch
            value={settings.autoAdvanceEnabled}
            onValueChange={(val) => updateSetting({ autoAdvanceEnabled: val })}
            trackColor={{ false: colors.disabled, true: colors.primaryContainer }}
            thumbColor={settings.autoAdvanceEnabled ? colors.primary : colors.textHint}
            accessibilityRole="switch"
            accessibilityLabel={t("settings.auto_advance", lang)}
            accessibilityState={{ checked: settings.autoAdvanceEnabled }}
          />
        </View>

        {settings.autoAdvanceEnabled && (
          <>
            <View style={[styles.divider, { backgroundColor: colors.disabled }]} />
            <View style={styles.row}>
              <Text style={[styles.rowLabel, { color: colors.text }]}>
                {t("settings.advance_interval", lang)}
              </Text>
              <View style={styles.stepper}>
                <TouchableOpacity
                  style={[styles.stepBtn, { backgroundColor: colors.controlBg }]}
                  onPress={() =>
                    updateSetting({ autoAdvanceSeconds: Math.max(1, settings.autoAdvanceSeconds - 1) })
                  }
                  activeOpacity={0.65}
                  accessibilityRole="button"
                  accessibilityLabel={t("settings.decrease", lang, { name: t("settings.advance_interval", lang) })}
                >
                  <Text style={[styles.stepBtnText, { color: colors.text }]}>-</Text>
                </TouchableOpacity>
                <Text style={[styles.stepValue, { color: colors.text }]}>
                  {settings.autoAdvanceSeconds}s
                </Text>
                <TouchableOpacity
                  style={[styles.stepBtn, { backgroundColor: colors.controlBg }]}
                  onPress={() =>
                    updateSetting({ autoAdvanceSeconds: Math.min(30, settings.autoAdvanceSeconds + 1) })
                  }
                  activeOpacity={0.65}
                  accessibilityRole="button"
                  accessibilityLabel={t("settings.increase", lang, { name: t("settings.advance_interval", lang) })}
                >
                  <Text style={[styles.stepBtnText, { color: colors.text }]}>+</Text>
                </TouchableOpacity>
              </View>
            </View>
          </>
        )}
      </View>

      {/* TEXT-TO-SPEECH */}
      <Text style={[styles.sectionHeader, { color: colors.textSecondary }]}>
        {t("settings.tts", lang)}
      </Text>

      <View style={[styles.group, { backgroundColor: colors.surface }]}>
        <View style={[styles.row, { paddingBottom: 0 }]}>
          <Text style={[styles.rowLabel, { color: colors.text }]}>
            {t("settings.tts_language", lang)}
          </Text>
        </View>
        <View style={styles.chipRow}>
          {TTS_LANGUAGES.map((opt) => {
            const isActive = settings.ttsLanguage === opt.key;
            return (
              <TouchableOpacity
                key={opt.key}
                style={[
                  styles.chip,
                  { backgroundColor: isActive ? colors.primary : colors.controlBg },
                ]}
                onPress={() => updateSetting({ ttsLanguage: opt.key })}
                activeOpacity={0.65}
                accessibilityRole="button"
                accessibilityLabel={`${t(opt.label, lang)}${isActive ? ", selected" : ""}`}
                accessibilityState={{ selected: isActive }}
              >
                <Text
                  style={[
                    styles.chipText,
                    { color: isActive ? colors.onPrimary : colors.textSecondary },
                  ]}
                >
                  {t(opt.label, lang)}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <View style={[styles.divider, { backgroundColor: colors.disabled }]} />

        <View style={styles.row}>
          <Text style={[styles.rowLabel, { color: colors.text }]}>
            {t("settings.tts_speed", lang)}
          </Text>
          <View style={styles.stepper}>
            <TouchableOpacity
              style={[styles.stepBtn, { backgroundColor: colors.controlBg }]}
              onPress={() =>
                updateSetting({
                  ttsRate: Math.max(0.5, Math.round((settings.ttsRate - 0.25) * 100) / 100),
                })
              }
              activeOpacity={0.65}
              accessibilityRole="button"
              accessibilityLabel={t("settings.decrease", lang, { name: t("settings.tts_speed", lang) })}
            >
              <Text style={[styles.stepBtnText, { color: colors.text }]}>-</Text>
            </TouchableOpacity>
            <Text style={[styles.stepValue, { color: colors.text }]}>
              {settings.ttsRate.toFixed(2)}x
            </Text>
            <TouchableOpacity
              style={[styles.stepBtn, { backgroundColor: colors.controlBg }]}
              onPress={() =>
                updateSetting({
                  ttsRate: Math.min(2.0, Math.round((settings.ttsRate + 0.25) * 100) / 100),
                })
              }
              activeOpacity={0.65}
              accessibilityRole="button"
              accessibilityLabel={t("settings.increase", lang, { name: t("settings.tts_speed", lang) })}
            >
              <Text style={[styles.stepBtnText, { color: colors.text }]}>+</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={[styles.divider, { backgroundColor: colors.disabled }]} />

        <View style={styles.row}>
          <Text style={[styles.rowLabel, { color: colors.text }]}>
            {t("settings.tts_auto_read", lang)}
          </Text>
          <Switch
            value={settings.ttsAutoRead}
            onValueChange={(val) => updateSetting({ ttsAutoRead: val })}
            trackColor={{ false: colors.disabled, true: colors.primaryContainer }}
            thumbColor={settings.ttsAutoRead ? colors.primary : colors.textHint}
            accessibilityRole="switch"
            accessibilityLabel={t("settings.tts_auto_read", lang)}
            accessibilityState={{ checked: settings.ttsAutoRead }}
          />
        </View>
      </View>

      {/* NOTIFICATIONS */}
      <Text style={[styles.sectionHeader, { color: colors.textSecondary }]}>
        {t("settings.notifications", lang)}
      </Text>

      <View style={[styles.group, { backgroundColor: colors.surface }]}>
        <View style={styles.row}>
          <Text style={[styles.rowLabel, { color: colors.text }]}>
            {t("settings.daily_reminder", lang)}
          </Text>
          <Switch
            value={settings.dailyReminderEnabled}
            onValueChange={handleDailyReminderToggle}
            trackColor={{ false: colors.disabled, true: colors.primaryContainer }}
            thumbColor={settings.dailyReminderEnabled ? colors.primary : colors.textHint}
            accessibilityRole="switch"
            accessibilityLabel={t("settings.daily_reminder", lang)}
            accessibilityState={{ checked: settings.dailyReminderEnabled }}
          />
        </View>

        {settings.dailyReminderEnabled && (
          <>
            <View style={[styles.divider, { backgroundColor: colors.disabled }]} />
            <View style={styles.row}>
              <Text style={[styles.rowLabel, { color: colors.text }]}>
                {t("settings.reminder_time", lang)}
              </Text>
              <View style={styles.stepper}>
                <TouchableOpacity
                  style={[styles.stepBtn, { backgroundColor: colors.controlBg }]}
                  onPress={() => handleReminderTimeChange("daily", "dailyReminderHour", "dailyReminderMinute", -1)}
                  activeOpacity={0.65}
                  accessibilityRole="button"
                  accessibilityLabel="Earlier"
                >
                  <Text style={[styles.stepBtnText, { color: colors.text }]}>-</Text>
                </TouchableOpacity>
                <Text style={[styles.stepValue, { color: colors.text }]}>
                  {formatTime(settings.dailyReminderHour, settings.dailyReminderMinute)}
                </Text>
                <TouchableOpacity
                  style={[styles.stepBtn, { backgroundColor: colors.controlBg }]}
                  onPress={() => handleReminderTimeChange("daily", "dailyReminderHour", "dailyReminderMinute", 1)}
                  activeOpacity={0.65}
                  accessibilityRole="button"
                  accessibilityLabel="Later"
                >
                  <Text style={[styles.stepBtnText, { color: colors.text }]}>+</Text>
                </TouchableOpacity>
              </View>
            </View>
          </>
        )}

        <View style={[styles.divider, { backgroundColor: colors.disabled }]} />

        <View style={styles.row}>
          <Text style={[styles.rowLabel, { color: colors.text }]}>
            {t("settings.streak_reminder", lang)}
          </Text>
          <Switch
            value={settings.streakReminderEnabled}
            onValueChange={handleStreakReminderToggle}
            trackColor={{ false: colors.disabled, true: colors.primaryContainer }}
            thumbColor={settings.streakReminderEnabled ? colors.primary : colors.textHint}
            accessibilityRole="switch"
            accessibilityLabel={t("settings.streak_reminder", lang)}
            accessibilityState={{ checked: settings.streakReminderEnabled }}
          />
        </View>

        {settings.streakReminderEnabled && (
          <>
            <View style={[styles.divider, { backgroundColor: colors.disabled }]} />
            <View style={styles.row}>
              <Text style={[styles.rowLabel, { color: colors.text }]}>
                {t("settings.reminder_time", lang)}
              </Text>
              <View style={styles.stepper}>
                <TouchableOpacity
                  style={[styles.stepBtn, { backgroundColor: colors.controlBg }]}
                  onPress={() => handleReminderTimeChange("streak", "streakReminderHour", "streakReminderMinute", -1)}
                  activeOpacity={0.65}
                  accessibilityRole="button"
                  accessibilityLabel="Earlier"
                >
                  <Text style={[styles.stepBtnText, { color: colors.text }]}>-</Text>
                </TouchableOpacity>
                <Text style={[styles.stepValue, { color: colors.text }]}>
                  {formatTime(settings.streakReminderHour, settings.streakReminderMinute)}
                </Text>
                <TouchableOpacity
                  style={[styles.stepBtn, { backgroundColor: colors.controlBg }]}
                  onPress={() => handleReminderTimeChange("streak", "streakReminderHour", "streakReminderMinute", 1)}
                  activeOpacity={0.65}
                  accessibilityRole="button"
                  accessibilityLabel="Later"
                >
                  <Text style={[styles.stepBtnText, { color: colors.text }]}>+</Text>
                </TouchableOpacity>
              </View>
            </View>
          </>
        )}
      </View>

      {/* READING GOALS */}
      <Text style={[styles.sectionHeader, { color: colors.textSecondary }]}>
        {t("settings.goals", lang)}
      </Text>

      <View style={[styles.group, { backgroundColor: colors.surface }]}>
        <View style={styles.row}>
          <Text style={[styles.rowLabel, { color: colors.text }]}>
            {t("settings.daily_goal", lang)}
          </Text>
          <View style={styles.stepper}>
            <TouchableOpacity
              style={[styles.stepBtn, { backgroundColor: colors.controlBg }]}
              onPress={() =>
                updateSetting({ dailyGoalSentences: Math.max(10, settings.dailyGoalSentences - 10) })
              }
              activeOpacity={0.65}
              accessibilityRole="button"
              accessibilityLabel={t("settings.decrease", lang, { name: t("settings.daily_goal", lang) })}
            >
              <Text style={[styles.stepBtnText, { color: colors.text }]}>-</Text>
            </TouchableOpacity>
            <Text style={[styles.stepValue, { color: colors.text }]}>
              {settings.dailyGoalSentences} {t("settings.sentences_unit", lang)}
            </Text>
            <TouchableOpacity
              style={[styles.stepBtn, { backgroundColor: colors.controlBg }]}
              onPress={() =>
                updateSetting({ dailyGoalSentences: Math.min(200, settings.dailyGoalSentences + 10) })
              }
              activeOpacity={0.65}
              accessibilityRole="button"
              accessibilityLabel={t("settings.increase", lang, { name: t("settings.daily_goal", lang) })}
            >
              <Text style={[styles.stepBtnText, { color: colors.text }]}>+</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={[styles.divider, { backgroundColor: colors.disabled }]} />

        <View style={styles.row}>
          <Text style={[styles.rowLabel, { color: colors.text }]}>
            {t("settings.today", lang)}
          </Text>
          <Text style={[styles.rowValue, { color: colors.primary }]}>
            {todaySentences} / {settings.dailyGoalSentences}
          </Text>
        </View>

        {stats && (
          <>
            <View style={[styles.divider, { backgroundColor: colors.disabled }]} />
            <View style={styles.row}>
              <Text style={[styles.rowLabel, { color: colors.text }]}>
                {t("settings.current_streak", lang)}
              </Text>
              <Text style={[styles.rowValue, { color: colors.text }]}>
                {t("settings.days", lang, { count: stats.currentStreak })}
              </Text>
            </View>
            <View style={[styles.divider, { backgroundColor: colors.disabled }]} />
            <View style={styles.row}>
              <Text style={[styles.rowLabel, { color: colors.text }]}>
                {t("settings.longest_streak", lang)}
              </Text>
              <Text style={[styles.rowValue, { color: colors.text }]}>
                {t("settings.days", lang, { count: stats.longestStreak })}
              </Text>
            </View>
          </>
        )}
      </View>

      {/* BACKUP */}
      <Text style={[styles.sectionHeader, { color: colors.textSecondary }]}>
        {t("settings.backup", lang)}
      </Text>

      <View style={[styles.group, { backgroundColor: colors.surface }]}>
        <TouchableOpacity
          style={styles.row}
          onPress={handleExport}
          activeOpacity={0.65}
          accessibilityRole="button"
          accessibilityLabel={t("settings.export_library", lang)}
          accessibilityHint={t("settings.export_hint", lang)}
        >
          <Text style={[styles.rowLabel, { color: colors.primary }]}>
            {t("settings.export_library", lang)}
          </Text>
        </TouchableOpacity>

        <View style={[styles.divider, { backgroundColor: colors.disabled }]} />

        <TouchableOpacity
          style={styles.row}
          onPress={handleImport}
          activeOpacity={0.65}
          accessibilityRole="button"
          accessibilityLabel={t("settings.import_backup", lang)}
          accessibilityHint={t("settings.import_hint", lang)}
        >
          <Text style={[styles.rowLabel, { color: colors.primary }]}>
            {t("settings.import_backup", lang)}
          </Text>
        </TouchableOpacity>
      </View>

      {/* ABOUT & RESET */}
      <Text style={[styles.sectionHeader, { color: colors.textSecondary }]}>
        {t("settings.about", lang)}
      </Text>

      <View style={[styles.group, { backgroundColor: colors.surface }]}>
        <View style={styles.row}>
          <Text style={[styles.rowLabel, { color: colors.text }]}>
            {t("settings.version", lang)}
          </Text>
          <Text style={[styles.rowValue, { color: colors.textSecondary }]}>
            {t("settings.version_value", lang)}
          </Text>
        </View>

        <View style={[styles.divider, { backgroundColor: colors.disabled }]} />

        <TouchableOpacity
          style={styles.row}
          onPress={handleResetSettings}
          activeOpacity={0.65}
          accessibilityRole="button"
          accessibilityLabel={t("settings.reset_settings", lang)}
        >
          <View>
            <Text style={[styles.rowLabel, { color: colors.destructive }]}>
              {t("settings.reset_settings", lang)}
            </Text>
            <Text style={[styles.resetDesc, { color: colors.textSecondary }]}>
              {t("settings.reset_settings_desc", lang)}
            </Text>
          </View>
        </TouchableOpacity>

        <View style={[styles.divider, { backgroundColor: colors.disabled }]} />

        <TouchableOpacity
          style={styles.row}
          onPress={handleResetStats}
          activeOpacity={0.65}
          accessibilityRole="button"
          accessibilityLabel={t("settings.reset_stats", lang)}
        >
          <View>
            <Text style={[styles.rowLabel, { color: colors.destructive }]}>
              {t("settings.reset_stats", lang)}
            </Text>
            <Text style={[styles.resetDesc, { color: colors.textSecondary }]}>
              {t("settings.reset_stats_desc", lang)}
            </Text>
          </View>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: 16,
  },
  sectionHeader: {
    fontSize: 13,
    fontWeight: "600",
    letterSpacing: 0.5,
    marginTop: 28,
    marginBottom: 10,
    paddingHorizontal: 4,
  },
  group: {
    borderRadius: 14,
    overflow: "hidden",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 14,
    minHeight: 48,
  },
  rowLabel: {
    fontSize: 16,
    flex: 1,
  },
  rowValue: {
    fontSize: 15,
    fontWeight: "500",
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 16,
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 14,
    gap: 8,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    minHeight: 36,
  },
  chipText: {
    fontSize: 13,
    fontWeight: "600",
  },
  stepper: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  stepBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  stepBtnText: {
    fontSize: 20,
    fontWeight: "600",
  },
  stepValue: {
    fontSize: 16,
    fontWeight: "600",
    minWidth: 40,
    textAlign: "center",
  },
  resetDesc: { fontSize: 12, marginTop: 2 },
  gridRow: { flexDirection: "row", flexWrap: "wrap", paddingHorizontal: 12, paddingBottom: 12, gap: 8 },
  gridCard: { width: "47%", paddingVertical: 14, paddingHorizontal: 12, borderRadius: 12, alignItems: "center", borderWidth: 2, borderColor: "transparent" },
  gridCardDot: { width: 12, height: 12, borderRadius: 6, marginBottom: 6 },
  gridCardPreview: { fontSize: 20, fontWeight: "700", marginBottom: 4 },
  gridCardLabel: { fontSize: 12, fontWeight: "600" },
});
