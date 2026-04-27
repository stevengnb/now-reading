import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

// Notification channel IDs (used for scheduling identifiers)
const DAILY_REMINDER_ID = "daily-reading-reminder";
const STREAK_REMINDER_ID = "streak-reminder";

/**
 * Configure notification handler (call once at app startup).
 */
export function configureNotifications() {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowAlert: true, // SDK < 53 compat
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });

  // Android notification channel — not supported in Expo Go; ignore error
  if (Platform.OS === "android") {
    Notifications.setNotificationChannelAsync("reading-reminders", {
      name: "Reading Reminders",
      importance: Notifications.AndroidImportance.DEFAULT,
      sound: true,
    }).catch(() => {});
  }
}

/**
 * Request notification permissions.
 * @returns {boolean} Whether permission was granted.
 */
export async function requestPermissions() {
  const { status: existing } = await Notifications.getPermissionsAsync();
  if (existing === "granted") return true;

  const { status } = await Notifications.requestPermissionsAsync();
  return status === "granted";
}

async function scheduleReminder(id, cancelFn, hour, minute, title, body) {
  await cancelFn();
  const granted = await requestPermissions();
  if (!granted) return false;
  await Notifications.scheduleNotificationAsync({
    identifier: id,
    content: {
      title,
      body,
      sound: true,
      ...(Platform.OS === "android" && { channelId: "reading-reminders" }),
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour,
      minute,
    },
  });
  return true;
}

export async function scheduleDailyReminder(hour, minute, title, body) {
  return scheduleReminder(DAILY_REMINDER_ID, cancelDailyReminder, hour, minute, title, body);
}

export async function scheduleStreakReminder(hour, minute, title, body) {
  return scheduleReminder(STREAK_REMINDER_ID, cancelStreakReminder, hour, minute, title, body);
}

/**
 * Cancel the daily reading reminder.
 */
export async function cancelDailyReminder() {
  await Notifications.cancelScheduledNotificationAsync(DAILY_REMINDER_ID).catch(() => {});
}

/**
 * Cancel the streak reminder.
 */
export async function cancelStreakReminder() {
  await Notifications.cancelScheduledNotificationAsync(STREAK_REMINDER_ID).catch(() => {});
}

/**
 * Cancel all scheduled notifications.
 */
export async function cancelAllReminders() {
  await Promise.all([cancelDailyReminder(), cancelStreakReminder()]);
}

/**
 * Get all currently scheduled notifications (for debugging).
 */
export async function getScheduledNotifications() {
  return Notifications.getAllScheduledNotificationsAsync();
}
