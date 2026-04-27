import React, { useState, useEffect } from "react";
import { View, Text, ScrollView, StyleSheet, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "../contexts/ThemeContext";
import { getStats, getTodaySentences, getTodaySeconds } from "../utils/stats";
import { t, dayName } from "../utils/i18n";

function formatDuration(totalSeconds) {
  if (totalSeconds < 60) return `${totalSeconds}s`;
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  if (mins < 60) return secs > 0 ? `${mins}m ${secs}s` : `${mins}m`;
  const hrs = Math.floor(mins / 60);
  const remainMins = mins % 60;
  return remainMins > 0 ? `${hrs}h ${remainMins}m` : `${hrs}h`;
}

function StatCard({ label, value, colors, large }) {
  return (
    <View
      style={[styles.statCard, { backgroundColor: colors.surface }]}
      accessibilityRole="text"
      accessibilityLabel={`${label}: ${value}`}
    >
      <Text style={[styles.statValue, large && styles.statValueLarge, { color: colors.text }]}>
        {value}
      </Text>
      <Text style={[styles.statLabel, { color: colors.textSecondary }]}>{label}</Text>
    </View>
  );
}

export default function StatsScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const { colors, settings } = useTheme();
  const { width, height } = useWindowDimensions();
  const isLandscape = width > height;
  const lang = settings?.appLanguage ?? "id";
  const [stats, setStats] = useState(null);

  useEffect(() => {
    navigation.setOptions({ title: t("stats.title", lang) });
    getStats().then(setStats);
  }, [navigation, lang]);

  if (!stats) return null;

  const todaySentences = getTodaySentences(stats);
  const todaySeconds = getTodaySeconds(stats);
  const dailyGoal = settings?.dailyGoalSentences ?? 50;
  const goalPct = Math.min(100, Math.round((todaySentences / dailyGoal) * 100));

  // Calculate total reading time across all days
  const totalSeconds = Object.values(stats.dailyLog).reduce(
    (sum, day) => sum + (day.seconds ?? 0),
    0
  );

  // Last 7 days data
  const last7 = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    last7.push({
      label: i === 0 ? t("stats.today", lang) : dayName(d.getDay(), lang),
      sentences: stats.dailyLog[key]?.sentences ?? 0,
    });
  }
  const maxSentences = Math.max(...last7.map((d) => d.sentences), dailyGoal, 1);

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={[
        { paddingBottom: insets.bottom + 32 },
        isLandscape && styles.containerLandscape,
      ]}
    >
      {/* Daily goal progress */}
      <View style={[styles.section, { backgroundColor: colors.surface }]}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>
          {t("stats.today_goal", lang)}
        </Text>
        <Text style={[styles.goalText, { color: colors.primary }]}>
          {t("stats.sentences_progress", lang, { current: todaySentences, goal: dailyGoal })}
        </Text>
        <View style={[styles.goalTrack, { backgroundColor: colors.disabled }]}>
          <View
            style={[styles.goalFill, { width: `${goalPct}%`, backgroundColor: colors.primary }]}
          />
        </View>
        {todaySentences > dailyGoal && (
          <Text style={[styles.goalPct, { color: colors.textSecondary }]}>
            {t("stats.goal_exceeded", lang, { count: todaySentences - dailyGoal })}
          </Text>
        )}
        {todaySentences <= dailyGoal && (
          <Text style={[styles.goalPct, { color: colors.textTertiary }]}>
            {t("stats.pct_complete", lang, { pct: goalPct })}
          </Text>
        )}
        {todaySeconds > 0 && (
          <Text style={[styles.goalSub, { color: colors.textSecondary }]}>
            {t("stats.reading_today", lang, { time: formatDuration(todaySeconds) })}
          </Text>
        )}
      </View>

      {/* Streak cards */}
      <View style={styles.cardRow}>
        <StatCard
          label={t("stats.current_streak", lang)}
          value={t("stats.days", lang, { count: stats.currentStreak })}
          colors={colors}
          large
        />
        <StatCard
          label={t("stats.longest_streak", lang)}
          value={t("stats.days", lang, { count: stats.longestStreak })}
          colors={colors}
          large
        />
      </View>

      {/* All-time stats */}
      <View style={styles.cardRow}>
        <StatCard label={t("stats.total_sentences", lang)} value={stats.totalSentencesRead.toLocaleString()} colors={colors} />
        <StatCard label={t("stats.docs_completed", lang)} value={String(stats.completedDocuments)} colors={colors} />
      </View>
      <View style={styles.cardRow}>
        <StatCard label={t("stats.total_time", lang)} value={formatDuration(totalSeconds)} colors={colors} />
        <StatCard label={t("stats.days_active", lang)} value={String(Object.keys(stats.dailyLog).length)} colors={colors} />
      </View>

      {/* Last 7 days bar chart */}
      <View style={[styles.section, { backgroundColor: colors.surface }]}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>
          {t("stats.last_7_days", lang)}
        </Text>
        <View style={[styles.chartRow, { position: "relative" }]}>
          {(() => {
            const goalLinePercent = Math.min(100, (dailyGoal / maxSentences) * 100);
            return (
              <>
                <View
                  style={[
                    styles.goalLine,
                    {
                      bottom: `${goalLinePercent}%`,
                      backgroundColor: colors.textTertiary,
                    },
                  ]}
                />
                <Text
                  style={[
                    styles.goalLineLabel,
                    {
                      color: colors.textTertiary,
                      bottom: `${goalLinePercent}%`,
                    },
                  ]}
                >
                  {t("stats.goal_line", lang)}
                </Text>
              </>
            );
          })()}
          {last7.map((day, i) => (
            <View key={i} style={styles.chartCol} accessibilityLabel={`${day.label}: ${day.sentences}`}>
              <Text style={[styles.chartValue, { color: colors.textTertiary }]}>
                {day.sentences > 0 ? day.sentences : ""}
              </Text>
              <View style={[styles.chartBarTrack, { backgroundColor: colors.disabled }]}>
                <View
                  style={[
                    styles.chartBar,
                    {
                      height: `${Math.round((day.sentences / maxSentences) * 100)}%`,
                      backgroundColor:
                        day.sentences === 0
                          ? colors.disabled
                          : day.sentences >= dailyGoal
                          ? colors.chartBarGoal
                          : colors.chartBarDefault,
                    },
                  ]}
                />
              </View>
              <Text style={[styles.chartLabel, { color: colors.textSecondary }]}>{day.label}</Text>
            </View>
          ))}
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  containerLandscape: {
    paddingHorizontal: 32,
  },
  section: {
    borderRadius: 14,
    padding: 20,
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "700",
    marginBottom: 12,
  },
  goalText: {
    fontSize: 22,
    fontWeight: "700",
    marginBottom: 10,
  },
  goalTrack: {
    height: 10,
    borderRadius: 5,
    overflow: "hidden",
  },
  goalFill: {
    height: 10,
    borderRadius: 5,
  },
  goalPct: {
    fontSize: 13,
    marginTop: 6,
  },
  goalSub: {
    fontSize: 13,
    marginTop: 4,
  },
  cardRow: {
    flexDirection: "row",
    gap: 12,
    marginBottom: 12,
  },
  statCard: {
    flex: 1,
    borderRadius: 14,
    padding: 18,
    alignItems: "center",
  },
  statValue: {
    fontSize: 20,
    fontWeight: "700",
    marginBottom: 4,
  },
  statValueLarge: {
    fontSize: 24,
  },
  statLabel: {
    fontSize: 13,
    fontWeight: "500",
  },
  chartRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
    height: 120,
  },
  chartCol: {
    flex: 1,
    alignItems: "center",
  },
  chartValue: {
    fontSize: 10,
    marginBottom: 4,
    height: 14,
  },
  chartBarTrack: {
    width: 20,
    flex: 1,
    borderRadius: 4,
    justifyContent: "flex-end",
    overflow: "hidden",
  },
  chartBar: {
    width: 20,
    borderRadius: 4,
    minHeight: 2,
  },
  chartLabel: {
    fontSize: 11,
    marginTop: 6,
  },
  goalLine: {
    position: "absolute",
    left: 0,
    right: 0,
    height: 1,
    opacity: 0.5,
  },
  goalLineLabel: {
    position: "absolute",
    left: -30,
    fontSize: 10,
    fontWeight: "500",
  },
});
