import React, { useState, useRef, useCallback } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "../contexts/ThemeContext";
import { t } from "../utils/i18n";

export default function OnboardingScreen() {
  const { colors, settings, updateSetting } = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const isLandscape = width > height;
  const [currentPage, setCurrentPage] = useState(0);
  const flatListRef = useRef(null);
  const lang = settings?.appLanguage ?? "id";

  const PAGES = [
    {
      title: t("onboarding.welcome_title", lang),
      subtitle: t("onboarding.welcome_subtitle", lang),
      description: t("onboarding.welcome_desc", lang),
    },
    {
      title: t("onboarding.sentence_title", lang),
      subtitle: t("onboarding.sentence_subtitle", lang),
      description: t("onboarding.sentence_desc", lang),
    },
    {
      title: t("onboarding.powerful_title", lang),
      subtitle: t("onboarding.powerful_subtitle", lang),
      description: t("onboarding.powerful_desc", lang),
    },
    {
      title: t("onboarding.ready_title", lang),
      subtitle: t("onboarding.ready_subtitle", lang),
      description: t("onboarding.ready_desc", lang),
    },
  ];

  const isLastPage = currentPage === PAGES.length - 1;

  const onViewableItemsChanged = useCallback(({ viewableItems }) => {
    if (viewableItems.length > 0) {
      setCurrentPage(viewableItems[0].index);
    }
  }, []);

  const viewabilityConfig = useRef({ viewAreaCoveragePercentThreshold: 50 }).current;

  function goToPage(index) {
    flatListRef.current?.scrollToIndex({ index, animated: true });
  }

  async function handleComplete() {
    await updateSetting({ onboardingComplete: true });
  }

  function handleSkip() {
    handleComplete();
  }

  const renderPage = useCallback(({ item }) => (
    <View style={[styles.page, { width }]}>
      <View style={[styles.pageContent, isLandscape && styles.pageContentLandscape]}>
        <Text style={[styles.title, isLandscape && styles.titleLandscape, { color: colors.text }]}>
          {item.title}
        </Text>
        <Text style={[styles.subtitle, { color: colors.primary }]}>{item.subtitle}</Text>
        <Text style={[styles.description, { color: colors.textSecondary }]}>
          {item.description}
        </Text>
      </View>
    </View>
  ), [width, colors, isLandscape]);

  return (
    <View style={[styles.container, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      {/* Skip button */}
      {!isLastPage && (
        <TouchableOpacity
          style={styles.skipBtn}
          onPress={handleSkip}
          activeOpacity={0.65}
          accessibilityRole="button"
          accessibilityLabel={t("onboarding.skip", lang)}
        >
          <Text style={[styles.skipText, { color: colors.textTertiary }]}>
            {t("onboarding.skip", lang)}
          </Text>
        </TouchableOpacity>
      )}

      {/* Pages */}
      <FlatList
        ref={flatListRef}
        data={PAGES}
        renderItem={renderPage}
        keyExtractor={(_, i) => String(i)}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onViewableItemsChanged={onViewableItemsChanged}
        viewabilityConfig={viewabilityConfig}
        bounces={false}
        style={styles.flatList}
      />

      {/* Bottom area */}
      <View style={[styles.bottomArea, { paddingBottom: Math.max(insets.bottom, 20) + 16 }]}>
        {/* Dots */}
        <View style={styles.dotRow}>
          {PAGES.map((_, i) => (
            <View
              key={i}
              style={[
                styles.dot,
                {
                  backgroundColor: i === currentPage ? colors.primary : colors.disabled,
                },
              ]}
              accessibilityLabel={t("onboarding.page_indicator", lang, { current: i + 1, total: PAGES.length })}
            />
          ))}
        </View>

        {/* Action button */}
        {isLastPage ? (
          <TouchableOpacity
            style={[styles.actionBtn, isLandscape && styles.actionBtnLandscape, { backgroundColor: colors.primary }]}
            onPress={handleComplete}
            activeOpacity={0.65}
            accessibilityRole="button"
            accessibilityLabel={t("onboarding.get_started", lang)}
          >
            <Text style={[styles.actionBtnText, { color: colors.onPrimary }]}>
              {t("onboarding.get_started", lang)}
            </Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={[styles.actionBtn, isLandscape && styles.actionBtnLandscape, { backgroundColor: colors.primary }]}
            onPress={() => goToPage(currentPage + 1)}
            activeOpacity={0.65}
            accessibilityRole="button"
            accessibilityLabel={t("onboarding.next", lang)}
          >
            <Text style={[styles.actionBtnText, { color: colors.onPrimary }]}>
              {t("onboarding.next", lang)}
            </Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  skipBtn: {
    position: "absolute",
    top: 60,
    right: 24,
    zIndex: 10,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  skipText: {
    fontSize: 15,
    fontWeight: "500",
  },
  flatList: {
    flex: 1,
  },
  page: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  pageContent: {
    alignItems: "center",
    paddingHorizontal: 32,
  },
  pageContentLandscape: {
    paddingHorizontal: 64,
  },
  title: {
    fontSize: 28,
    fontWeight: "700",
    textAlign: "center",
    marginBottom: 12,
  },
  titleLandscape: {
    fontSize: 24,
  },
  subtitle: {
    fontSize: 18,
    fontWeight: "500",
    textAlign: "center",
    marginBottom: 20,
  },
  description: {
    fontSize: 16,
    lineHeight: 26,
    textAlign: "center",
    paddingHorizontal: 8,
  },
  bottomArea: {
    alignItems: "center",
    paddingHorizontal: 40,
  },
  dotRow: {
    flexDirection: "row",
    marginBottom: 28,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginHorizontal: 4,
  },
  actionBtn: {
    width: "100%",
    borderRadius: 16,
    paddingVertical: 18,
    alignItems: "center",
  },
  actionBtnLandscape: {
    width: "60%",
  },
  actionBtnText: {
    fontSize: 18,
    fontWeight: "700",
  },
});
