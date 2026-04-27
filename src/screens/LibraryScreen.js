import React, { useState, useCallback, useEffect, useRef, useMemo } from "react";
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  StyleSheet,
  useWindowDimensions,
  Modal,
  TextInput,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as DocumentPicker from "expo-document-picker";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { getDocuments, saveDocument, deleteDocument, getAllProgress, reorderDocument, updateDocumentMeta, getFirstSentence } from "../utils/storage";
import { parseDocument, parseFromUrl } from "../utils/parser";
import { useTheme } from "../contexts/ThemeContext";
import { getStats, getTodaySentences } from "../utils/stats";
import { t } from "../utils/i18n";

const EXTENSION_RE = /\.(docx|txt|pdf|epub)$/i;

export default function LibraryScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const isLandscape = screenWidth > screenHeight;
  const { colors, settings } = useTheme();
  const lang = settings?.appLanguage ?? "id";
  const [documents, setDocuments] = useState([]);
  const [progress, setProgress] = useState({});
  const [uploadModalVisible, setUploadModalVisible] = useState(false);
  const [loading, setLoading] = useState(false);
  const [initialLoad, setInitialLoad] = useState(true);
  const [renameModalVisible, setRenameModalVisible] = useState(false);
  const [renameTarget, setRenameTarget] = useState(null);
  const [renameInput, setRenameInput] = useState("");
  const [urlModalVisible, setUrlModalVisible] = useState(false);
  const [urlInput, setUrlInput] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [todaySentences, setTodaySentences] = useState(0);
  const [sortMode, setSortMode] = useState("recent");
  const [firstSentences, setFirstSentences] = useState({});
  const [sortModalVisible, setSortModalVisible] = useState(false);
  const [fabTooltipVisible, setFabTooltipVisible] = useState(false);
  const fabTooltipTimer = useRef(null);
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const searchDebounceTimer = useRef(null);

  const loadDocuments = useCallback(async () => {
    const [docs, allProgress, stats] = await Promise.all([
      getDocuments(),
      getAllProgress(),
      getStats(),
    ]);
    setDocuments(docs);
    setProgress(allProgress);
    setTodaySentences(getTodaySentences(stats));
    setInitialLoad(false);

    // Load first sentences for duplicate documents
    const displayNames = {};
    docs.forEach((doc) => {
      const name = doc.name.replace(EXTENSION_RE, "");
      displayNames[name] = (displayNames[name] || 0) + 1;
    });

    const duplicateIds = docs
      .filter((doc) => displayNames[doc.name.replace(EXTENSION_RE, "")] > 1)
      .map((doc) => doc.id);

    if (duplicateIds.length > 0) {
      const results = await Promise.all(duplicateIds.map((docId) => getFirstSentence(docId)));
      const newFirstSentences = Object.fromEntries(duplicateIds.map((id, i) => [id, results[i]]));
      setFirstSentences(newFirstSentences);
    } else {
      setFirstSentences({});
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadDocuments();
    }, [loadDocuments])
  );

  // One-time FAB tooltip
  useEffect(() => {
    async function checkTooltip() {
      const shown = await AsyncStorage.getItem("fab_tooltip_shown");
      if (!shown) {
        setFabTooltipVisible(true);
        await AsyncStorage.setItem("fab_tooltip_shown", "true");
        fabTooltipTimer.current = setTimeout(() => setFabTooltipVisible(false), 3000);
      }
    }
    checkTooltip();
    return () => { if (fabTooltipTimer.current) clearTimeout(fabTooltipTimer.current); };
  }, []);

  useEffect(() => {
    return () => { if (searchDebounceTimer.current) clearTimeout(searchDebounceTimer.current); };
  }, []);

  async function handleUpload(mimeTypes) {
    setUploadModalVisible(false);
    const result = await DocumentPicker.getDocumentAsync({
      type: mimeTypes,
      copyToCacheDirectory: true,
    });

    if (result.canceled) return;

    const file = result.assets[0];
    const MAX_FILE_BYTES = 20 * 1024 * 1024; // 20 MB
    if (file.size != null && file.size > MAX_FILE_BYTES) {
      Alert.alert(t("common.error", lang), "File is too large to import (max 20 MB). Please use a smaller document.");
      return;
    }
    setLoading(true);
    try {
      const sentences = await parseDocument(file.uri, file.name);
      if (sentences.length === 0) {
        Alert.alert(t("library.empty_doc", lang), t("library.empty_doc_msg", lang));
        return;
      }
      await saveDocument(file.name, sentences);
      await loadDocuments();
    } catch (err) {
      Alert.alert(t("common.error", lang), err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleUrlImport() {
    const url = urlInput.trim();
    if (!url) return;
    setUrlModalVisible(false);
    setUrlInput("");
    setLoading(true);
    try {
      const sentences = await parseFromUrl(url);
      if (sentences.length === 0) {
        Alert.alert(t("library.empty_page", lang), t("library.empty_page_msg", lang));
        return;
      }
      // Use domain as document name
      let name;
      try {
        name = new URL(url).hostname.replace("www.", "");
      } catch {
        name = "Web Import";
      }
      await saveDocument(name, sentences);
      await loadDocuments();
    } catch (err) {
      Alert.alert(t("library.import_error", lang), err.message);
    } finally {
      setLoading(false);
    }
  }

  function handlePasteText() {
    setUploadModalVisible(false);
    navigation.navigate("Paste");
  }

  function openRenameModal(doc) {
    setRenameTarget(doc);
    setRenameInput(doc.name.replace(EXTENSION_RE, ""));
    setRenameModalVisible(true);
  }

  async function handleRename() {
    if (!renameTarget || !renameInput.trim()) return;
    setRenameModalVisible(false);
    try {
      const extMatch = renameTarget.name.match(EXTENSION_RE);
      const newName = renameInput.trim() + (extMatch ? extMatch[0] : "");
      await updateDocumentMeta(renameTarget.id, { name: newName });
      await loadDocuments();
    } catch {
      Alert.alert(t("common.error", lang), "Failed to rename document.");
    }
    setRenameTarget(null);
  }

  const handleDelete = useCallback((doc) => {
    const displayName = doc.name.replace(EXTENSION_RE, "");
    Alert.alert(
      t("library.delete_title", lang),
      t("library.delete_confirm", lang, { name: displayName }),
      [
        { text: t("common.cancel", lang), style: "cancel" },
        {
          text: t("common.delete", lang),
          style: "destructive",
          onPress: async () => {
            try {
              await deleteDocument(doc.id);
              await loadDocuments();
            } catch {
              Alert.alert(t("common.error", lang), "Failed to delete document.");
            }
          },
        },
      ]
    );
  }, [loadDocuments, lang]);

  async function handleReorder(docId, direction) {
    await reorderDocument(docId, direction);
    await loadDocuments();
  }

  async function handleToggleFinished(doc) {
    const newFinished = !doc.finished;
    await updateDocumentMeta(doc.id, { finished: newFinished });
    await loadDocuments();
  }

  function showSortOptions() {
    setSortModalVisible(true);
  }


  function showDocOptions(doc) {
    const displayName = doc.name.replace(EXTENSION_RE, "");
    const idx = documents.findIndex((d) => d.id === doc.id);
    const isFirst = idx === 0;
    const isLast = idx === documents.length - 1;

    const options = [
      { text: t("library.rename", lang), onPress: () => openRenameModal(doc) },
    ];

    // Reorder options
    if (!isFirst) {
      options.push({ text: t("library.move_top", lang), onPress: () => handleReorder(doc.id, "top") });
      options.push({ text: t("library.move_up", lang), onPress: () => handleReorder(doc.id, "up") });
    }
    if (!isLast) {
      options.push({ text: t("library.move_down", lang), onPress: () => handleReorder(doc.id, "down") });
    }

    // Finished toggle
    options.push({
      text: doc.finished ? t("library.mark_unfinished", lang) : t("library.mark_finished", lang),
      onPress: () => handleToggleFinished(doc),
    });

    options.push({ text: t("common.delete", lang), style: "destructive", onPress: () => handleDelete(doc) });
    options.push({ text: t("common.cancel", lang), style: "cancel" });

    Alert.alert(displayName, null, options);
  }

  function estimateReadTime(sentenceCount) {
    // Avg ~15 words per sentence, 200 WPM reading speed
    const minutes = Math.ceil((sentenceCount * 15) / 200);
    if (minutes < 1) return "< 1 min";
    return `${minutes} min`;
  }

  function formatUploadDate(isoDate) {
    if (!isoDate) return "";
    try {
      const d = new Date(isoDate);
      return d.toLocaleDateString(lang === "id" ? "id-ID" : "en-US", {
        day: "numeric",
        month: "short",
        year: "numeric",
      });
    } catch {
      return "";
    }
  }

  const filteredDocs = useMemo(() => {
    let docs = debouncedSearch.trim()
      ? documents.filter((d) => d.name.toLowerCase().includes(debouncedSearch.toLowerCase()))
      : [...documents];
    if (sortMode === "az") {
      docs.sort((a, b) => a.name.localeCompare(b.name));
    } else if (sortMode === "pct") {
      docs.sort((a, b) => {
        const pA = a.sentenceCount > 0 ? (progress[a.id] ?? 0) / a.sentenceCount : 0;
        const pB = b.sentenceCount > 0 ? (progress[b.id] ?? 0) / b.sentenceCount : 0;
        return pB - pA;
      });
    }
    // "recent" keeps original order (by uploadedAt desc from storage)
    return docs;
  }, [documents, debouncedSearch, sortMode, progress]);

  const renderItem = useCallback(({ item }) => {
    const current = progress[item.id] ?? 0;
    const total = item.sentenceCount;
    const pct = total > 0 ? Math.round((current / total) * 100) : 0;
    const displayName = item.name.replace(EXTENSION_RE, "");
    const readTime = estimateReadTime(total);
    const uploadDate = formatUploadDate(item.uploadedAt);

    return (
      <TouchableOpacity
        style={[styles.docItem, { backgroundColor: colors.surfaceVariant, shadowColor: colors.shadow }]}
        onPress={() => navigation.navigate("Reader", { documentId: item.id })}
        onLongPress={() => showDocOptions(item)}
        activeOpacity={0.65}
        accessibilityRole="button"
        accessibilityLabel={`${displayName}, ${total} sentences, ${pct}% read, ${readTime}`}
        accessibilityHint={t("annotations.go_hint", lang)}
      >
        <View style={styles.docInfo}>
          <View style={styles.docNameRow}>
            <Text style={[styles.docName, { color: colors.text }]} numberOfLines={2}>{displayName}</Text>
            {item.finished && (
              <View style={[styles.finishedBadge, { backgroundColor: colors.primaryContainer }]}>
                <Text style={[styles.finishedBadgeText, { color: colors.primary }]}>
                  {t("library.finished", lang)}
                </Text>
              </View>
            )}
          </View>
          <Text style={[styles.docMeta, { color: colors.textSecondary }]}>
            {total} {lang === "id" ? "kalimat" : "sentences"} · {readTime} · {pct}% {lang === "id" ? "dibaca" : "read"}
          </Text>
          {uploadDate ? (
            <Text style={[styles.docUploadDate, { color: colors.textTertiary }]}>
              {t("library.uploaded", lang, { date: uploadDate })}
            </Text>
          ) : null}
          {firstSentences[item.id] && (
            <Text style={{ color: colors.textTertiary, fontSize: 12 }} numberOfLines={1}>
              {firstSentences[item.id]}
            </Text>
          )}
          <View style={[styles.progressBarTrack, { backgroundColor: colors.primaryContainer }]}>
            <View style={[styles.progressBarFill, { width: `${pct}%`, backgroundColor: colors.primary }]} />
          </View>
        </View>
        <Text style={[styles.arrow, { color: colors.border }]}>›</Text>
      </TouchableOpacity>
    );
  }, [progress, navigation, colors, handleDelete, lang, documents, firstSentences]);

  return (
    <View style={[styles.container, { paddingTop: insets.top + 16, backgroundColor: colors.background }]}>
      {/* Header row */}
      <View style={styles.headerRow}>
        <Text style={[styles.title, { color: colors.text }]}>
          {t("library.title", lang)}
        </Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
          <TouchableOpacity
            onPress={showSortOptions}
            style={styles.settingsBtn}
            activeOpacity={0.65}
            accessibilityRole="button"
            accessibilityLabel={t("library.sort_title", lang)}
          >
            <Ionicons name="swap-vertical-outline" size={22} color={colors.textSecondary} />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => navigation.navigate("Settings")}
            style={styles.settingsBtn}
            activeOpacity={0.65}
            accessibilityRole="button"
            accessibilityLabel={t("library.settings", lang)}
          >
            <Ionicons name="settings-outline" size={24} color={colors.textSecondary} />
          </TouchableOpacity>
        </View>
      </View>

      {/* Sort control - moved to header icon */}

      {/* Today's reading stat */}
      <TouchableOpacity
        onPress={() => navigation.navigate("Stats")}
        style={styles.todayStatRow}
        activeOpacity={0.65}
        accessibilityRole="button"
        accessibilityLabel={todaySentences > 0 ? t("library.today_stat", lang, { count: todaySentences }) : t("library.view_stats", lang)}
      >
        <Text style={[styles.todayStat, { color: colors.textTertiary }]}>
          {todaySentences > 0 ? t("library.today_stat", lang, { count: todaySentences }) : t("library.view_stats", lang)}
        </Text>
        <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} />
      </TouchableOpacity>

      {/* Search bar */}
      {documents.length > 3 && (
        <TextInput
          style={[styles.searchInput, { backgroundColor: colors.surfaceVariant, color: colors.text, borderColor: colors.border }]}
          value={searchQuery}
          onChangeText={(text) => {
            setSearchQuery(text);
            if (searchDebounceTimer.current) clearTimeout(searchDebounceTimer.current);
            searchDebounceTimer.current = setTimeout(() => setDebouncedSearch(text), 200);
          }}
          placeholder={t("library.search", lang)}
          placeholderTextColor={colors.textHint}
          accessibilityLabel={t("library.search", lang)}
        />
      )}

      {loading && (
        <View style={[styles.loadingOverlay, { backgroundColor: colors.overlay }]}>
          <ActivityIndicator size="large" color={colors.text} />
          <Text style={[styles.loadingText, { color: colors.textSecondary }]}>
            {t("library.processing", lang)}
          </Text>
        </View>
      )}

      {initialLoad ? (
        <View style={styles.emptyContainer}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <FlatList
          data={filteredDocs}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          numColumns={isLandscape ? 2 : 1}
          key={isLandscape ? "landscape" : "portrait"}
          columnWrapperStyle={isLandscape ? styles.columnWrapper : undefined}
          contentContainerStyle={[
            { paddingBottom: 100 },
            filteredDocs.length === 0 && styles.emptyContainer,
          ]}
          ListEmptyComponent={
            <Text style={[styles.empty, { color: colors.textHint }]}>
              {debouncedSearch ? t("library.no_search_results", lang) : t("library.no_docs", lang)}
            </Text>
          }
        />
      )}

      {/* FAB */}
      <TouchableOpacity
        style={[styles.fab, { bottom: insets.bottom + 20, backgroundColor: colors.primaryAccent, shadowColor: colors.shadow }]}
        onPress={() => setUploadModalVisible(true)}
        disabled={loading}
        activeOpacity={0.65}
        accessibilityRole="button"
        accessibilityLabel={t("library.add", lang)}
      >
        <Ionicons name="add" size={28} color="#FFFFFF" />
      </TouchableOpacity>

      {/* One-time FAB tooltip */}
      {fabTooltipVisible && (
        <TouchableOpacity
          style={[styles.fabTooltip, { bottom: insets.bottom + 84, backgroundColor: colors.surface, shadowColor: colors.shadow }]}
          onPress={() => setFabTooltipVisible(false)}
          activeOpacity={0.8}
        >
          <Text style={{ color: colors.text, fontSize: 13 }}>{t("library.fab_tooltip", lang)}</Text>
        </TouchableOpacity>
      )}

      {/* Upload modal */}
      <Modal
        visible={uploadModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setUploadModalVisible(false)}
      >
        <TouchableOpacity
          style={styles.modalBackdrop}
          activeOpacity={1}
          onPress={() => setUploadModalVisible(false)}
        >
          <View style={[styles.modalSheet, { backgroundColor: colors.surface }]}>
            <TouchableOpacity
              style={styles.modalOption}
              onPress={() => handleUpload([
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
              ])}
              activeOpacity={0.65}
              accessibilityRole="button"
              accessibilityLabel={t("library.upload_docx", lang)}
            >
              <Text style={[styles.modalOptionText, { color: colors.text }]}>
                {t("library.upload_docx", lang)}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.modalOption}
              onPress={() => handleUpload(["application/epub+zip"])}
              activeOpacity={0.65}
              accessibilityRole="button"
              accessibilityLabel={t("library.upload_epub", lang)}
            >
              <Text style={[styles.modalOptionText, { color: colors.text }]}>
                {t("library.upload_epub", lang)}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.modalOption}
              onPress={() => handleUpload(["text/plain"])}
              activeOpacity={0.65}
              accessibilityRole="button"
              accessibilityLabel={t("library.upload_txt", lang)}
            >
              <Text style={[styles.modalOptionText, { color: colors.text }]}>
                {t("library.upload_txt", lang)}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.modalOption}
              onPress={() => { setUploadModalVisible(false); setUrlModalVisible(true); }}
              activeOpacity={0.65}
              accessibilityRole="button"
              accessibilityLabel={t("library.import_url", lang)}
            >
              <Text style={[styles.modalOptionText, { color: colors.text }]}>
                {t("library.import_url", lang)}
              </Text>
              <Text style={[styles.modalOptionArrow, { color: colors.textTertiary }]}>›</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.modalOption}
              onPress={handlePasteText}
              activeOpacity={0.65}
              accessibilityRole="button"
              accessibilityLabel={t("library.paste_text", lang)}
            >
              <Text style={[styles.modalOptionText, { color: colors.text }]}>
                {t("library.paste_text", lang)}
              </Text>
              <Text style={[styles.modalOptionArrow, { color: colors.textTertiary }]}>›</Text>
            </TouchableOpacity>

            <View style={[styles.modalDivider, { backgroundColor: colors.disabled }]} />

            <TouchableOpacity
              style={styles.modalOption}
              onPress={() => setUploadModalVisible(false)}
              activeOpacity={0.65}
              accessibilityRole="button"
              accessibilityLabel={t("common.cancel", lang)}
            >
              <Text style={[styles.modalCancelText, { color: colors.textSecondary }]}>
                {t("common.cancel", lang)}
              </Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* URL import modal */}
      <Modal
        visible={urlModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setUrlModalVisible(false)}
      >
        <TouchableOpacity style={styles.modalBackdrop} activeOpacity={1} onPress={() => setUrlModalVisible(false)}>
          <View style={[styles.urlSheet, { backgroundColor: colors.surface }]} onStartShouldSetResponder={() => true}>
            <Text style={[styles.urlTitle, { color: colors.text }]}>
              {t("library.import_url_title", lang)}
            </Text>
            <TextInput
              style={[styles.urlInput, { borderColor: colors.border, color: colors.text, backgroundColor: colors.background }]}
              value={urlInput}
              onChangeText={setUrlInput}
              placeholder="https://example.com/article"
              placeholderTextColor={colors.textHint}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              autoFocus
              returnKeyType="go"
              onSubmitEditing={handleUrlImport}
              accessibilityLabel="URL"
            />
            <TouchableOpacity
              style={[styles.urlImportBtn, { backgroundColor: colors.primary }]}
              onPress={handleUrlImport}
              activeOpacity={0.65}
              accessibilityRole="button"
              accessibilityLabel={t("common.import", lang)}
            >
              <Text style={[styles.urlImportBtnText, { color: colors.onPrimary }]}>
                {t("common.import", lang)}
              </Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Rename modal */}
      <Modal
        visible={renameModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setRenameModalVisible(false)}
      >
        <TouchableOpacity style={styles.modalBackdrop} activeOpacity={1} onPress={() => setRenameModalVisible(false)}>
          <View style={[styles.urlSheet, { backgroundColor: colors.surface }]} onStartShouldSetResponder={() => true}>
            <Text style={[styles.urlTitle, { color: colors.text }]}>
              {t("library.rename_title", lang)}
            </Text>
            <TextInput
              style={[styles.urlInput, { borderColor: colors.border, color: colors.text, backgroundColor: colors.background }]}
              value={renameInput}
              onChangeText={setRenameInput}
              autoFocus
              selectTextOnFocus
              returnKeyType="done"
              onSubmitEditing={handleRename}
              accessibilityLabel={t("library.rename_title", lang)}
            />
            <TouchableOpacity
              style={[styles.urlImportBtn, { backgroundColor: colors.primary }]}
              onPress={handleRename}
              activeOpacity={0.65}
              accessibilityRole="button"
              accessibilityLabel={t("common.save", lang)}
            >
              <Text style={[styles.urlImportBtnText, { color: colors.onPrimary }]}>
                {t("common.save", lang)}
              </Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Sort modal */}
      <Modal
        visible={sortModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setSortModalVisible(false)}
      >
        <TouchableOpacity
          style={styles.modalBackdrop}
          activeOpacity={1}
          onPress={() => setSortModalVisible(false)}
        >
          <View style={[styles.modalSheet, { backgroundColor: colors.surface }]}>
            <Text style={[styles.sortTitle, { color: colors.textSecondary }]}>
              {t("library.sort_title", lang)}
            </Text>
            {[
              { key: "recent", label: t("library.sort_recent", lang) },
              { key: "az",     label: t("library.sort_az", lang) },
              { key: "pct",    label: t("library.sort_pct", lang) },
            ].map((opt) => (
              <TouchableOpacity
                key={opt.key}
                style={styles.modalOption}
                onPress={() => { setSortMode(opt.key); setSortModalVisible(false); }}
                activeOpacity={0.65}
                accessibilityRole="button"
                accessibilityLabel={opt.label}
                accessibilityState={{ selected: sortMode === opt.key }}
              >
                <Text style={[styles.modalOptionText, { color: colors.text }]}>{opt.label}</Text>
                {sortMode === opt.key && (
                  <Ionicons name="checkmark" size={20} color={colors.primary} />
                )}
              </TouchableOpacity>
            ))}
            <View style={[styles.modalDivider, { backgroundColor: colors.disabled }]} />
            <TouchableOpacity
              style={styles.modalOption}
              onPress={() => setSortModalVisible(false)}
              activeOpacity={0.65}
              accessibilityRole="button"
              accessibilityLabel={t("common.cancel", lang)}
            >
              <Text style={[styles.modalCancelText, { color: colors.textSecondary }]}>
                {t("common.cancel", lang)}
              </Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: 20,
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  title: {
    fontSize: 26,
    fontWeight: "700",
  },
  settingsBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  todayStatRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 44,
    marginBottom: 8,
  },
  todayStat: {
    fontSize: 13,
  },

  searchInput: {
    fontSize: 15,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 12,
  },
  columnWrapper: {
    gap: 12,
  },
  docItem: {
    flex: 1,
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    flexDirection: "row",
    alignItems: "center",
    shadowOpacity: 0.06,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  docInfo: {
    flex: 1,
  },
  docNameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 4,
  },
  docName: {
    fontSize: 16,
    fontWeight: "600",
    flexShrink: 1,
  },
  finishedBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
  },
  finishedBadgeText: {
    fontSize: 11,
    fontWeight: "700",
  },
  docMeta: {
    fontSize: 13,
    marginBottom: 2,
  },
  docUploadDate: {
    fontSize: 12,
    marginBottom: 6,
  },
  progressBarTrack: {
    height: 4,
    borderRadius: 2,
  },
  progressBarFill: {
    height: 4,
    borderRadius: 2,
  },
  arrow: {
    fontSize: 24,
    marginLeft: 8,
  },
  empty: {
    textAlign: "center",
    fontSize: 16,
    lineHeight: 26,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  fab: {
    position: "absolute",
    right: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
    shadowOpacity: 0.18,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  fabTooltip: {
    position: "absolute",
    right: 16,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  loadingOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 10,
    justifyContent: "center",
    alignItems: "center",
  },
  loadingText: {
    marginTop: 12,
    fontSize: 16,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.4)",
    justifyContent: "flex-end",
  },
  modalSheet: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingTop: 12,
    paddingBottom: 32,
    paddingHorizontal: 8,
  },
  sortTitle: {
    fontSize: 13,
    fontWeight: "600",
    letterSpacing: 0.5,
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  modalOption: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 16,
    paddingHorizontal: 20,
    borderRadius: 12,
  },
  modalOptionText: {
    fontSize: 17,
    flex: 1,
  },
  modalOptionArrow: {
    fontSize: 22,
  },
  modalDivider: {
    height: 1,
    marginHorizontal: 20,
    marginVertical: 4,
  },
  modalCancelText: {
    fontSize: 17,
    textAlign: "center",
    flex: 1,
  },
  urlSheet: {
    borderRadius: 20,
    padding: 24,
    width: 300,
    alignSelf: "center",
    marginBottom: 100,
  },
  urlTitle: {
    fontSize: 18,
    fontWeight: "600",
    marginBottom: 16,
    textAlign: "center",
  },
  urlInput: {
    fontSize: 15,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 16,
  },
  urlImportBtn: {
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
  },
  urlImportBtnText: {
    fontSize: 16,
    fontWeight: "700",
  },
});
