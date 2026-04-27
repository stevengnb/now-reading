import React, { useState, useEffect, useCallback } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  Alert,
} from "react-native";
import { useTheme } from "../contexts/ThemeContext";
import {
  getAnnotations,
  toggleBookmark,
  toggleHighlight,
  setNote,
  deleteAnnotations,
} from "../utils/annotations";
import { getDocumentById } from "../utils/storage";
import { t } from "../utils/i18n";

export default function AnnotationsScreen({ route, navigation }) {
  const { documentId, documentName } = route.params;
  const { colors, settings } = useTheme();
  const lang = settings?.appLanguage ?? "id";
  const [annotations, setAnnotations] = useState({ bookmarks: [], highlights: [], notes: {} });
  const [sentences, setSentences] = useState([]);
  const [activeTab, setActiveTab] = useState("bookmarks");

  const displayName = documentName.replace(/\.(docx|txt|pdf|epub)$/i, "");

  const TABS = [
    { key: "bookmarks", label: t("annotations.bookmarks", lang) },
    { key: "highlights", label: t("annotations.highlights", lang) },
    { key: "notes", label: t("annotations.notes", lang) },
  ];

  useEffect(() => {
    navigation.setOptions({ title: displayName });
  }, [navigation, displayName]);

  const loadData = useCallback(async () => {
    const [ann, doc] = await Promise.all([
      getAnnotations(documentId),
      getDocumentById(documentId),
    ]);
    setAnnotations(ann);
    if (doc) setSentences(doc.sentences);
  }, [documentId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  function navigateToSentence(sentenceIndex) {
    navigation.navigate("Reader", { documentId, jumpToIndex: sentenceIndex });
  }

  async function handleRemoveBookmark(sentenceIndex) {
    const updated = await toggleBookmark(documentId, sentenceIndex);
    setAnnotations(updated);
  }

  async function handleRemoveHighlight(sentenceIndex) {
    const updated = await toggleHighlight(documentId, sentenceIndex);
    setAnnotations(updated);
  }

  async function handleDeleteNote(sentenceIndex) {
    Alert.alert(t("annotations.delete_note", lang), t("annotations.delete_note_msg", lang), [
      { text: t("common.cancel", lang), style: "cancel" },
      {
        text: t("common.delete", lang),
        style: "destructive",
        onPress: async () => {
          const updated = await setNote(documentId, sentenceIndex, "");
          setAnnotations(updated);
        },
      },
    ]);
  }

  function handleClearAll() {
    Alert.alert(
      t("annotations.clear_title", lang),
      t("annotations.clear_msg", lang),
      [
        { text: t("common.cancel", lang), style: "cancel" },
        {
          text: t("annotations.clear_confirm", lang),
          style: "destructive",
          onPress: async () => {
            await deleteAnnotations(documentId);
            setAnnotations({ bookmarks: [], highlights: [], notes: {} });
          },
        },
      ]
    );
  }

  const bookmarkCount = annotations.bookmarks.length;
  const highlightCount = annotations.highlights.length;
  const noteCount = Object.keys(annotations.notes).length;
  const totalCount = bookmarkCount + highlightCount + noteCount;

  function getTabData() {
    switch (activeTab) {
      case "bookmarks":
        return annotations.bookmarks.map((idx) => ({ sentenceIndex: idx, type: "bookmark" }));
      case "highlights":
        return annotations.highlights.map((idx) => ({ sentenceIndex: idx, type: "highlight" }));
      case "notes":
        return Object.entries(annotations.notes).map(([idx, text]) => ({
          sentenceIndex: parseInt(idx, 10),
          type: "note",
          noteText: text,
        }));
      default:
        return [];
    }
  }

  function getTabCount(key) {
    if (key === "bookmarks") return bookmarkCount;
    if (key === "highlights") return highlightCount;
    return noteCount;
  }

  const renderItem = useCallback(({ item }) => {
    const preview = sentences[item.sentenceIndex] ?? "";

    return (
      <TouchableOpacity
        style={[styles.listItem, { backgroundColor: colors.surface }]}
        onPress={() => navigateToSentence(item.sentenceIndex)}
        onLongPress={() => {
          if (item.type === "bookmark") handleRemoveBookmark(item.sentenceIndex);
          else if (item.type === "highlight") handleRemoveHighlight(item.sentenceIndex);
          else if (item.type === "note") handleDeleteNote(item.sentenceIndex);
        }}
        activeOpacity={0.65}
        accessibilityRole="button"
        accessibilityLabel={`${t("annotations.sentence_label", lang, { num: item.sentenceIndex + 1 })}. ${item.type === "note" ? item.noteText : preview.slice(0, 80)}`}
        accessibilityHint={t("annotations.go_hint", lang)}
      >
        <View style={[styles.badge, { backgroundColor: colors.primaryContainer }]}>
          <Text style={[styles.badgeText, { color: colors.primary }]}>{t("annotations.sentence_label", lang, { num: item.sentenceIndex + 1 })}</Text>
        </View>
        <View style={styles.itemContent}>
          {item.type === "note" && (
            <Text style={[styles.noteText, { color: colors.text }]} numberOfLines={3}>
              {item.noteText}
            </Text>
          )}
          <Text
            style={[
              styles.previewText,
              { color: item.type === "note" ? colors.textTertiary : colors.text },
            ]}
            numberOfLines={2}
          >
            {preview}
          </Text>
        </View>
      </TouchableOpacity>
    );
  }, [sentences, colors, annotations, lang]);

  const tabData = getTabData();

  const emptyMessages = {
    bookmarks: t("annotations.no_bookmarks", lang),
    highlights: t("annotations.no_highlights", lang),
    notes: t("annotations.no_notes", lang),
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Tabs */}
      <View style={styles.tabRow}>
        {TABS.filter((tab) => getTabCount(tab.key) > 0).map((tab) => {
          const isActive = activeTab === tab.key;
          const count = getTabCount(tab.key);
          return (
            <TouchableOpacity
              key={tab.key}
              style={[
                styles.tab,
                { backgroundColor: isActive ? colors.primary : colors.controlBg },
              ]}
              onPress={() => setActiveTab(tab.key)}
              activeOpacity={0.65}
              accessibilityRole="tab"
              accessibilityLabel={`${tab.label} (${count})`}
              accessibilityState={{ selected: isActive }}
            >
              <Text
                style={[
                  styles.tabText,
                  { color: isActive ? colors.onPrimary : colors.textSecondary },
                ]}
              >
                {tab.label} ({count})
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* List */}
      <FlatList
        data={tabData}
        keyExtractor={(item) => `${item.type}-${item.sentenceIndex}`}
        renderItem={renderItem}
        contentContainerStyle={[
          styles.listContent,
          tabData.length === 0 && styles.emptyContainer,
        ]}
        ListEmptyComponent={
          <Text style={[styles.emptyText, { color: colors.textHint }]}>
            {emptyMessages[activeTab]}
          </Text>
        }
      />

      {/* Clear all */}
      {totalCount > 0 && (
        <TouchableOpacity
          style={[styles.clearBtn, { backgroundColor: colors.destructive }]}
          onPress={handleClearAll}
          activeOpacity={0.65}
          accessibilityRole="button"
          accessibilityLabel={t("annotations.clear_all", lang)}
        >
          <Text style={[styles.clearBtnText, { color: "#FFFFFF" }]}>
            {t("annotations.clear_all", lang)}
          </Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  tabRow: {
    flexDirection: "row",
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 8,
  },
  tab: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
  },
  tabText: {
    fontSize: 13,
    fontWeight: "600",
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 100,
  },
  listItem: {
    flexDirection: "row",
    padding: 14,
    borderRadius: 10,
    marginBottom: 8,
    alignItems: "flex-start",
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    marginRight: 12,
    marginTop: 2,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: "700",
  },
  itemContent: {
    flex: 1,
  },
  noteText: {
    fontSize: 15,
    lineHeight: 22,
    marginBottom: 4,
  },
  previewText: {
    fontSize: 14,
    lineHeight: 20,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  emptyText: {
    fontSize: 16,
    textAlign: "center",
  },
  clearBtn: {
    position: "absolute",
    bottom: 32,
    alignSelf: "center",
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 24,
  },
  clearBtnText: {
    fontSize: 14,
    fontWeight: "600",
  },
});
