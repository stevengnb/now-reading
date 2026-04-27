import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  StatusBar,
  ScrollView,
  ActivityIndicator,
  Animated,
  Easing,
  Modal,
  TextInput,
  PanResponder,
  Share,
  Alert,
  useWindowDimensions,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useKeepAwake } from "expo-keep-awake";
import * as Haptics from "expo-haptics";
import * as Clipboard from "expo-clipboard";
import * as Speech from "expo-speech";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { getDocumentById, getProgress, saveProgress, updateDocumentMeta } from "../utils/storage";
import { useTheme } from "../contexts/ThemeContext";
import { getAnnotations, toggleBookmark, toggleHighlight, setNote } from "../utils/annotations";
import { recordSentenceRead, recordSessionTime, recordDocumentCompleted } from "../utils/stats";
import { t } from "../utils/i18n";

const EXTENSION_RE = /\.(docx|txt|pdf|epub)$/i;
const VALID_DOC_ID = /^doc_\d+_[a-z0-9]+$/;
const MIN_FONT = 14;
const MAX_FONT = 48;
const SWIPE_THRESHOLD = 50;
const PRES_HINT_KEY = "@nowreading/presentation_hint_shown";

const FONT_FAMILIES = {
  lora: "Lora_400Regular",
  inter: "Inter_400Regular",
  openSans: "OpenSans_400Regular",
  openDyslexic: "OpenDyslexic_400Regular",
  system: undefined,
};

export default function ReaderScreen({ route, navigation }) {
  const { documentId, jumpToIndex: rawJumpToIndex } = route.params ?? {};
  const jumpToIndex = Number.isInteger(rawJumpToIndex) && rawJumpToIndex >= 0 ? rawJumpToIndex : undefined;
  const insets = useSafeAreaInsets();
  const { colors, settings, updateSetting } = useTheme();
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const isLandscape = screenWidth > screenHeight;
  const lang = settings?.appLanguage ?? "id";

  // Core state
  const [activeDoc, setActiveDoc] = useState(null);
  const [index, setIndex] = useState(null);
  const [jumpModalVisible, setJumpModalVisible] = useState(false);
  const [jumpInput, setJumpInput] = useState("");
  const scrollRef = useRef(null);

  // Animations
  const animOpacity = useRef(new Animated.Value(1)).current;
  const animY = useRef(new Animated.Value(0)).current;
  const isAnimating = useRef(false);
  const progressAnim = useRef(new Animated.Value(0)).current;

  // Feature state
  const [focusMode, setFocusMode] = useState(false);
  const [presentationMode, setPresentationMode] = useState(false);
  const [rsvpMode, setRsvpMode] = useState(false);
  const [rsvpWordIndex, setRsvpWordIndex] = useState(0);
  const rsvpTimerRef = useRef(null);
  const [autoAdvanceActive, setAutoAdvanceActive] = useState(settings?.autoAdvanceEnabled ?? false);
  const autoAdvanceTimerRef = useRef(null);
  const goToRef = useRef(null);
  const [presHintVisible, setPresHintVisible] = useState(false);
  const presHintTimer = useRef(null);
  const [moreMenuVisible, setMoreMenuVisible] = useState(false);
  const [searchVisible, setSearchVisible] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [noteModalVisible, setNoteModalVisible] = useState(false);
  const [noteText, setNoteText] = useState("");

  // Toast state
  const [toastMsg, setToastMsg] = useState(null);
  const toastAnim = useRef(new Animated.Value(0)).current;
  const toastTimer = useRef(null);
  const ttsDelayRef = useRef(null);

  function showToast(msg) {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToastMsg(msg);
    toastAnim.setValue(0);
    Animated.timing(toastAnim, { toValue: 1, duration: 200, useNativeDriver: true }).start();
    toastTimer.current = setTimeout(() => {
      Animated.timing(toastAnim, { toValue: 0, duration: 300, useNativeDriver: true }).start(() => setToastMsg(null));
    }, 2000);
  }

  // TTS state
  const [isSpeaking, setIsSpeaking] = useState(false);

  // Annotations state
  const [annotations, setAnnotations] = useState({ bookmarks: [], highlights: [], notes: {} });

  // Keep screen awake based on settings
  useKeepAwake(settings?.keepScreenAwake !== false ? "reader" : undefined);

  // Font settings
  const fontSize = settings?.fontSize ?? 22;
  const lineSpacing = settings?.lineSpacingMultiplier ?? 1.55;
  const fontFamily = FONT_FAMILIES[settings?.fontFamily] ?? FONT_FAMILIES.lora;

  // Load document
  const loadDocumentAndProgress = useCallback(async () => {
    if (!documentId || !VALID_DOC_ID.test(documentId)) {
      navigation.goBack();
      return;
    }
    const [doc, saved] = await Promise.all([
      getDocumentById(documentId),
      getProgress(documentId),
    ]);
    if (!doc) { navigation.goBack(); return; }
    setActiveDoc(doc);
    navigation.setOptions({ title: doc.name.replace(EXTENSION_RE, "") });
    const startIndex = jumpToIndex ?? saved;
    setIndex(startIndex);
    progressAnim.setValue((startIndex + 1) / doc.sentences.length);
  }, [documentId, navigation, progressAnim, jumpToIndex]);

  useEffect(() => {
    loadDocumentAndProgress();
  }, [loadDocumentAndProgress]);

  // Load annotations
  useEffect(() => {
    if (documentId) {
      getAnnotations(documentId).then(setAnnotations);
    }
  }, [documentId]);

  // Session timer
  const sessionStartRef = useRef(Date.now());

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      Speech.stop();
      if (rsvpTimerRef.current) clearInterval(rsvpTimerRef.current);
      if (autoAdvanceTimerRef.current) clearInterval(autoAdvanceTimerRef.current);
      if (presHintTimer.current) clearTimeout(presHintTimer.current);
      if (ttsDelayRef.current) clearTimeout(ttsDelayRef.current);
      if (toastTimer.current) clearTimeout(toastTimer.current);
      // Record session time
      const elapsed = Math.round((Date.now() - sessionStartRef.current) / 1000);
      if (elapsed > 5) recordSessionTime(elapsed);
    };
  }, []);

  // Show one-time presentation hint
  useEffect(() => {
    if (presentationMode) {
      AsyncStorage.getItem(PRES_HINT_KEY).then((val) => {
        if (!val) {
          setPresHintVisible(true);
          AsyncStorage.setItem(PRES_HINT_KEY, "1");
          presHintTimer.current = setTimeout(() => setPresHintVisible(false), 3000);
        }
      });
    } else {
      setPresHintVisible(false);
      if (presHintTimer.current) clearTimeout(presHintTimer.current);
    }
    return () => { if (presHintTimer.current) clearTimeout(presHintTimer.current); };
  }, [presentationMode]);

  // --- Navigation ---

  function animateTransition(direction, callback) {
    isAnimating.current = true;
    Animated.parallel([
      Animated.timing(animOpacity, {
        toValue: 0, duration: 80, useNativeDriver: true,
      }),
      Animated.timing(animY, {
        toValue: direction * -10, duration: 80, useNativeDriver: true,
      }),
    ]).start(() => {
      callback();
      animY.setValue(direction * 10);
      Animated.parallel([
        Animated.timing(animOpacity, {
          toValue: 1, duration: 140, easing: Easing.out(Easing.ease), useNativeDriver: true,
        }),
        Animated.timing(animY, {
          toValue: 0, duration: 140, easing: Easing.out(Easing.ease), useNativeDriver: true,
        }),
      ]).start(() => {
        isAnimating.current = false;
      });
    });
  }

  async function goTo(newIndex) {
    if (!activeDoc || isAnimating.current) return;
    const sents = activeDoc.sentences;
    const clamped = Math.max(0, Math.min(newIndex, sents.length - 1));
    if (clamped === index) return;

    // Haptic feedback
    if (settings?.hapticsEnabled !== false) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }

    const direction = clamped > index ? 1 : -1;
    Animated.timing(progressAnim, {
      toValue: (clamped + 1) / sents.length, duration: 300, useNativeDriver: false,
    }).start();
    animateTransition(direction, () => {
      setIndex(clamped);
      scrollRef.current?.scrollTo({ y: 0, animated: false });
    });

    await Promise.all([saveProgress(documentId, clamped), recordSentenceRead()]);

    // Auto-read with TTS
    if (settings?.ttsAutoRead && !rsvpMode) {
      Speech.stop();
      ttsDelayRef.current = setTimeout(() => {
        Speech.speak(sents[clamped], {
          language: settings?.ttsLanguage ?? "id-ID",
          rate: settings?.ttsRate ?? 1.0,
          onDone: () => setIsSpeaking(false),
          onStopped: () => setIsSpeaking(false),
        });
        setIsSpeaking(true);
      }, 250);
    }
  }
  goToRef.current = goTo;

  // --- Swipe gesture ---

  const panResponder = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => false,
    onMoveShouldSetPanResponder: (_, gestureState) => {
      return Math.abs(gestureState.dx) > 15 && Math.abs(gestureState.dy) < 30;
    },
    onPanResponderRelease: (_, gestureState) => {
      if (gestureState.dx < -SWIPE_THRESHOLD) {
        goTo(index + 1); // swipe left → next
      } else if (gestureState.dx > SWIPE_THRESHOLD) {
        goTo(index - 1); // swipe right → prev
      }
    },
  }), [index, activeDoc]);

  // --- Auto advance ---

  useEffect(() => {
    if (autoAdvanceActive && activeDoc) {
      const seconds = settings?.autoAdvanceSeconds ?? 5;
      autoAdvanceTimerRef.current = setInterval(() => {
        setIndex((prev) => {
          const next = prev + 1;
          if (next >= activeDoc.sentences.length) {
            setAutoAdvanceActive(false);
            return prev;
          }
          goToRef.current(next);
          return prev; // goTo handles the actual index change
        });
      }, seconds * 1000);
    } else if (autoAdvanceTimerRef.current) {
      clearInterval(autoAdvanceTimerRef.current);
      autoAdvanceTimerRef.current = null;
    }
    return () => {
      if (autoAdvanceTimerRef.current) clearInterval(autoAdvanceTimerRef.current);
    };
  }, [autoAdvanceActive, activeDoc, settings?.autoAdvanceSeconds]);

  // --- RSVP mode ---

  function startRsvp() {
    setRsvpMode(true);
    setRsvpWordIndex(0);
  }

  function stopRsvp() {
    setRsvpMode(false);
    if (rsvpTimerRef.current) clearInterval(rsvpTimerRef.current);
    rsvpTimerRef.current = null;
  }

  useEffect(() => {
    if (rsvpMode && activeDoc && index !== null) {
      const words = activeDoc.sentences[index].split(/\s+/);
      const wpm = 250;
      const interval = 60000 / wpm;
      setRsvpWordIndex(0);
      rsvpTimerRef.current = setInterval(() => {
        setRsvpWordIndex((prev) => {
          if (prev >= words.length - 1) {
            clearInterval(rsvpTimerRef.current);
            rsvpTimerRef.current = null;
            // Auto-advance to next sentence after a pause
            setTimeout(() => {
              if (index < activeDoc.sentences.length - 1) {
                goToRef.current(index + 1);
                setRsvpWordIndex(0);
              } else {
                stopRsvp();
              }
            }, 500);
            return prev;
          }
          return prev + 1;
        });
      }, interval);
    }
    return () => {
      if (rsvpTimerRef.current) clearInterval(rsvpTimerRef.current);
    };
  }, [rsvpMode, index, activeDoc]);

  // --- TTS ---

  function handleTtsToggle() {
    if (isSpeaking) {
      Speech.stop();
      setIsSpeaking(false);
    } else if (activeDoc && index !== null) {
      Speech.speak(activeDoc.sentences[index], {
        language: settings?.ttsLanguage ?? "id-ID",
        rate: settings?.ttsRate ?? 1.0,
        onDone: () => setIsSpeaking(false),
        onStopped: () => setIsSpeaking(false),
      });
      setIsSpeaking(true);
    }
  }

  // --- Clipboard / Share ---

  function handleCopy() {
    if (activeDoc && index !== null) {
      Clipboard.setStringAsync(activeDoc.sentences[index]);
      if (settings?.hapticsEnabled !== false) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
    }
    setMoreMenuVisible(false);
  }

  async function handleShare() {
    if (activeDoc && index !== null) {
      await Share.share({
        message: activeDoc.sentences[index],
      });
    }
    setMoreMenuVisible(false);
  }

  // --- Mark as finished ---

  async function handleMarkFinished() {
    setMoreMenuVisible(false);
    if (activeDoc.finished) return;
    await recordDocumentCompleted();
    await updateDocumentMeta(documentId, { finished: true });
    setActiveDoc((prev) => ({ ...prev, finished: true }));
    Alert.alert(
      t("reader.doc_completed", lang),
      t("reader.doc_completed_msg", lang)
    );
  }

  // --- Annotations ---

  async function handleToggleBookmark() {
    const updated = await toggleBookmark(documentId, index);
    setAnnotations(updated);
    if (settings?.hapticsEnabled !== false) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }
  }

  async function handleToggleHighlight() {
    const updated = await toggleHighlight(documentId, index);
    setAnnotations(updated);
    setMoreMenuVisible(false);
  }

  function openNoteEditor() {
    setNoteText(annotations.notes[index] ?? "");
    setNoteModalVisible(true);
    setMoreMenuVisible(false);
  }

  async function saveNoteAndClose() {
    const updated = await setNote(documentId, index, noteText);
    setAnnotations(updated);
    setNoteModalVisible(false);
  }

  // --- Search ---

  function performSearch(query) {
    setSearchQuery(query);
    if (!query.trim() || !activeDoc) {
      setSearchResults([]);
      return;
    }
    const lower = query.toLowerCase();
    const results = [];
    for (let i = 0; i < activeDoc.sentences.length; i++) {
      if (activeDoc.sentences[i].toLowerCase().includes(lower)) {
        results.push({ index: i, text: activeDoc.sentences[i] });
        if (results.length >= 500) break;
      }
    }
    setSearchResults(results);
  }

  function jumpFromSearch(targetIndex) {
    setSearchVisible(false);
    setSearchQuery("");
    setSearchResults([]);
    goTo(targetIndex);
  }

  // --- Font size (reader-local adjustment, persisted via settings) ---

  function handleFontChange(delta) {
    const newSize = Math.max(MIN_FONT, Math.min(MAX_FONT, fontSize + delta));
    if (newSize !== fontSize) {
      updateSetting({ fontSize: newSize });
    }
  }

  // --- Loading state ---

  if (!activeDoc || index === null) {
    return (
      <View style={[styles.container, styles.loadingContainer, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  const { sentences } = activeDoc;
  const sentence = sentences[index] ?? "";
  const words = sentence.split(/\s+/);
  const isBookmarked = annotations.bookmarks.includes(index);
  const isHighlighted = annotations.highlights.includes(index);
  const hasNote = !!annotations.notes[index];
  const isLastSentence = index === sentences.length - 1;
  const isFirstSentence = index === 0;
  const isFinished = !!activeDoc.finished;
  const showChrome = !focusMode && !presentationMode;
  const displayFontSize = presentationMode ? Math.min(fontSize + 10, MAX_FONT) : fontSize;

  function handleJump() {
    const parsed = parseInt(jumpInput, 10);
    if (isNaN(parsed)) return;
    const clamped = Math.max(1, Math.min(parsed, sentences.length));
    goTo(clamped - 1);
    setJumpModalVisible(false);
  }

  return (
    <>
    <View style={[styles.container, { backgroundColor: colors.background }]} {...panResponder.panHandlers}>
      <StatusBar barStyle={colors.statusBar} />

      {showChrome && (
        <>
          {/* Progress bar */}
          <View style={[styles.progressBarTrack, { backgroundColor: colors.disabled }]}>
            <Animated.View
              style={[
                styles.progressBarFill,
                {
                  backgroundColor: colors.primary,
                  width: progressAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: ["0%", "100%"],
                  }),
                },
              ]}
            />
          </View>

          {/* Counter + controls */}
          <View style={[styles.topRow, isLandscape && styles.topRowLandscape]}>
            <TouchableOpacity
              onPress={() => { setJumpInput(String(index + 1)); setJumpModalVisible(true); }}
              activeOpacity={0.65}
              accessibilityRole="button"
              accessibilityLabel={t("reader.sentence_of", lang, { current: index + 1, total: sentences.length })}
            >
              <Text style={[styles.counter, { color: colors.textSecondary }]}>
                {t("reader.counter_of", lang, { current: index + 1, total: sentences.length })}
              </Text>
            </TouchableOpacity>

            {/* Action buttons */}
            <View style={styles.actionRow}>
              <TouchableOpacity
                onPress={handleToggleBookmark}
                style={[styles.iconBtn, { backgroundColor: isBookmarked ? colors.primaryContainer : colors.controlBg }]}
                accessibilityRole="button"
                accessibilityLabel={isBookmarked ? t("reader.remove_bookmark", lang) : t("reader.add_bookmark", lang)}
              >
                <Ionicons name={isBookmarked ? "bookmark" : "bookmark-outline"} size={22} color={isBookmarked ? colors.primaryAccent : colors.textSecondary} />
              </TouchableOpacity>

              <TouchableOpacity
                onPress={handleTtsToggle}
                style={[styles.iconBtn, { backgroundColor: isSpeaking ? colors.primaryContainer : colors.controlBg }]}
                accessibilityRole="button"
                accessibilityLabel={isSpeaking ? t("reader.stop_reading", lang) : t("reader.read_aloud", lang)}
              >
                <Ionicons name="volume-medium-outline" size={22} color={isSpeaking ? colors.primaryAccent : colors.textSecondary} />
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => setMoreMenuVisible(true)}
                style={[styles.iconBtn, { backgroundColor: colors.controlBg }]}
                accessibilityRole="button"
                accessibilityLabel={t("reader.more_actions", lang)}
              >
                <Ionicons name="ellipsis-horizontal" size={22} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>
          </View>
        </>
      )}

      {/* Sentence area */}
      <ScrollView
        ref={scrollRef}
        style={[styles.sentenceArea, isLandscape && styles.sentenceAreaLandscape]}
        contentContainerStyle={styles.sentenceContent}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View style={{ opacity: animOpacity, transform: [{ translateY: animY }] }}>
          {rsvpMode ? (
            <Text
              style={[
                styles.sentence,
                {
                  fontSize: displayFontSize + 8,
                  lineHeight: Math.round((displayFontSize + 8) * lineSpacing),
                  color: colors.text,
                  fontFamily,
                  textAlign: "center",
                },
              ]}
            >
              {words[rsvpWordIndex] ?? ""}
            </Text>
          ) : (
            <Text
              style={[
                styles.sentence,
                {
                  fontSize: displayFontSize,
                  lineHeight: Math.round(displayFontSize * lineSpacing),
                  color: colors.text,
                  fontFamily,
                  ...((isBookmarked || isHighlighted) && {
                    borderLeftWidth: 3,
                    borderLeftColor: colors.primaryAccent,
                    paddingLeft: 12,
                  }),
                },
              ]}
            >
              {sentence}
            </Text>
          )}
          {hasNote && showChrome && (
            <TouchableOpacity onPress={openNoteEditor} style={[styles.noteIndicator, { backgroundColor: colors.surfaceVariant }]}>
              <Text style={[styles.noteText, { color: colors.textSecondary }]} numberOfLines={2}>
                Note: {annotations.notes[index]}
              </Text>
            </TouchableOpacity>
          )}
        </Animated.View>
      </ScrollView>

      {/* Navigation - tap areas in focus mode, buttons otherwise */}
      {focusMode ? (
        <View style={styles.focusTapRow}>
          <TouchableOpacity
            style={styles.focusTapLeft}
            onPress={() => goTo(index - 1)}
            disabled={isFirstSentence}
            accessibilityRole="button"
            accessibilityLabel={t("reader.prev_sentence", lang)}
          />
          <TouchableOpacity
            style={styles.focusTapCenter}
            onPress={() => { setFocusMode(false); }}
            accessibilityRole="button"
            accessibilityLabel={t("reader.exit_focus", lang)}
          >
            <Text style={[styles.focusExitHint, { color: colors.textHint }]}>
              {t("reader.exit_focus_hint", lang)}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.focusTapRight}
            onPress={() => goTo(index + 1)}
            disabled={isLastSentence}
            accessibilityRole="button"
            accessibilityLabel={t("reader.next_sentence", lang)}
          />
        </View>
      ) : !presentationMode ? (
        <View style={[styles.navRow, { paddingBottom: Math.max(insets.bottom, 20) + 12 }, isLandscape && styles.navRowLandscape]}>
          <TouchableOpacity
            style={[styles.navBtn, { backgroundColor: isFirstSentence ? colors.disabled : colors.primary }]}
            onPress={() => goTo(index - 1)}
            disabled={isFirstSentence}
            activeOpacity={0.65}
            accessibilityRole="button"
            accessibilityLabel={t("reader.prev_sentence", lang)}
            accessibilityState={{ disabled: isFirstSentence }}
          >
            <View style={styles.navBtnContent}>
              <Ionicons name="chevron-back" size={20} color={isFirstSentence ? colors.disabledText : colors.onPrimary} />
              <Text style={[styles.navBtnText, { color: isFirstSentence ? colors.disabledText : colors.onPrimary }]}>
                {t("reader.prev", lang)}
              </Text>
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.navBtn, { backgroundColor: isLastSentence ? colors.disabled : colors.primary }]}
            onPress={() => goTo(index + 1)}
            disabled={isLastSentence}
            activeOpacity={0.65}
            accessibilityRole="button"
            accessibilityLabel={t("reader.next_sentence", lang)}
            accessibilityState={{ disabled: isLastSentence }}
          >
            <View style={styles.navBtnContent}>
              <Text style={[styles.navBtnText, { color: isLastSentence ? colors.disabledText : colors.onPrimary }]}>
                {t("reader.next", lang)}
              </Text>
              <Ionicons name="chevron-forward" size={20} color={isLastSentence ? colors.disabledText : colors.onPrimary} />
            </View>
          </TouchableOpacity>
        </View>
      ) : (
        // Presentation mode — tap anywhere to advance, minimal exit button
        <TouchableOpacity
          style={styles.presTapArea}
          onPress={() => { if (!isLastSentence) goTo(index + 1); }}
          activeOpacity={1}
          accessibilityRole="button"
          accessibilityLabel={t("reader.next_sentence", lang)}
        >
          {presHintVisible && (
            <Animated.View style={[styles.presHint, { backgroundColor: colors.surface }]}>
              <Text style={[styles.presHintText, { color: colors.text }]}>
                {t("reader.tap_to_advance", lang)}
              </Text>
            </Animated.View>
          )}
          <TouchableOpacity
            style={[styles.presExitBtn, { backgroundColor: colors.text + "4D" }]}
            onPress={() => setPresentationMode(false)}
            accessibilityRole="button"
            accessibilityLabel={t("reader.exit_presentation", lang)}
          >
            <Ionicons name="close" size={18} color={colors.background} />
          </TouchableOpacity>
        </TouchableOpacity>
      )}
    </View>

    {/* Jump modal */}
    <Modal visible={jumpModalVisible} transparent animationType="fade" onRequestClose={() => setJumpModalVisible(false)}>
      <TouchableOpacity style={styles.jumpBackdrop} activeOpacity={1} onPress={() => setJumpModalVisible(false)}>
        <View style={[styles.jumpSheet, { backgroundColor: colors.surface }]} onStartShouldSetResponder={() => true}>
          <Text style={[styles.jumpTitle, { color: colors.text }]}>
            {t("reader.go_to_sentence", lang)}
          </Text>
          <TextInput
            style={[styles.jumpInput, { borderColor: colors.border, color: colors.text, backgroundColor: colors.background }]}
            value={jumpInput}
            onChangeText={setJumpInput}
            keyboardType="number-pad"
            selectTextOnFocus
            autoFocus
            returnKeyType="go"
            onSubmitEditing={handleJump}
            accessibilityLabel={t("reader.sentence_label", lang, { max: sentences.length })}
          />
          <Text style={[styles.jumpRange, { color: colors.textTertiary }]}>
            {t("reader.sentence_range", lang, { max: sentences.length })}
          </Text>
          <TouchableOpacity
            style={[styles.jumpGoBtn, { backgroundColor: colors.primary }]}
            activeOpacity={0.65}
            onPress={handleJump}
            accessibilityRole="button"
            accessibilityLabel={t("reader.go_to_label", lang)}
          >
            <Text style={[styles.jumpGoBtnText, { color: colors.onPrimary }]}>
              {t("common.go", lang)}
            </Text>
          </TouchableOpacity>
        </View>
      </TouchableOpacity>
    </Modal>

    {/* More actions menu */}
    <Modal visible={moreMenuVisible} transparent animationType="fade" onRequestClose={() => setMoreMenuVisible(false)}>
      <TouchableOpacity style={styles.menuBackdrop} activeOpacity={1} onPress={() => setMoreMenuVisible(false)}>
        <View style={[styles.menuSheet, { backgroundColor: colors.surface }]}>
          {/* Drag handle */}
          <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, alignSelf: "center", marginBottom: 8, marginTop: 4 }} />

          {/* Sentence actions */}
          <Text style={[styles.menuSectionHeader, { color: colors.textTertiary }]}>{t("reader.section_sentence", lang)}</Text>
          <MenuItem icon="copy-outline" label={t("reader.copy", lang)} onPress={handleCopy} colors={colors} />
          <MenuItem icon="share-outline" label={t("reader.share", lang)} onPress={handleShare} colors={colors} />
          <MenuItem icon="create-outline" label={hasNote ? t("reader.edit_note", lang) : t("reader.add_note", lang)} onPress={openNoteEditor} colors={colors} />
          <MenuItem icon="color-fill-outline" label={isHighlighted ? t("reader.remove_highlight", lang) : t("reader.highlight", lang)} onPress={handleToggleHighlight} colors={colors} destructive={isHighlighted} />

          {/* Reading mode */}
          <Text style={[styles.menuSectionHeader, { color: colors.textTertiary }]}>{t("reader.section_reading", lang)}</Text>
          <MenuItem icon="expand-outline" label={focusMode ? t("reader.exit_focus", lang) : t("reader.focus_mode", lang)} onPress={() => { setFocusMode(!focusMode); if (!focusMode) showToast(t("reader.toast_focus", lang)); setMoreMenuVisible(false); }} colors={colors} />
          <MenuItem icon="tv-outline" label={presentationMode ? t("reader.exit_presentation", lang) : t("reader.presentation", lang)} onPress={() => { setPresentationMode(!presentationMode); setFocusMode(false); if (!presentationMode) showToast(t("reader.toast_presentation", lang)); setMoreMenuVisible(false); }} colors={colors} />
          <MenuItem icon="flash-outline" label={rsvpMode ? t("reader.stop_rsvp", lang) : t("reader.rsvp", lang)} onPress={() => { rsvpMode ? stopRsvp() : startRsvp(); setMoreMenuVisible(false); }} colors={colors} />
          <MenuItem
            icon="timer-outline"
            label={autoAdvanceActive ? t("reader.stop_auto", lang) : t("reader.auto_advance", lang, { seconds: settings?.autoAdvanceSeconds ?? 5 })}
            onPress={() => { setAutoAdvanceActive(!autoAdvanceActive); setMoreMenuVisible(false); }}
            colors={colors}
          />

          {/* Document */}
          <Text style={[styles.menuSectionHeader, { color: colors.textTertiary }]}>{t("reader.section_document", lang)}</Text>
          <MenuItem
            icon="list-outline"
            label={t("reader.view_annotations", lang)}
            onPress={() => { setMoreMenuVisible(false); navigation.navigate("Annotations", { documentId, documentName: activeDoc.name }); }}
            colors={colors}
          />
          <MenuItem icon="search-outline" label={t("reader.search_in_doc", lang)} onPress={() => { setMoreMenuVisible(false); setSearchVisible(true); }} colors={colors} />
          <MenuItem
            icon="checkmark-circle-outline"
            label={isFinished ? t("reader.already_finished", lang) : t("reader.mark_finished", lang)}
            onPress={isFinished ? () => setMoreMenuVisible(false) : handleMarkFinished}
            colors={colors}
            secondary={isFinished}
          />
        </View>
      </TouchableOpacity>
    </Modal>

    {/* Search modal */}
    <Modal visible={searchVisible} transparent animationType="slide" onRequestClose={() => setSearchVisible(false)}>
      <View style={[styles.searchContainer, { backgroundColor: colors.background }]}>
        <View style={styles.searchHeader}>
          <TextInput
            style={[styles.searchInput, { borderColor: colors.border, color: colors.text, backgroundColor: colors.surface }]}
            value={searchQuery}
            onChangeText={performSearch}
            placeholder={t("reader.search_placeholder", lang)}
            placeholderTextColor={colors.textHint}
            autoFocus
            accessibilityLabel={t("reader.search_in_doc", lang)}
          />
          <TouchableOpacity
            onPress={() => { setSearchVisible(false); setSearchQuery(""); setSearchResults([]); }}
            style={[styles.searchCloseBtn, { backgroundColor: colors.controlBg }]}
            accessibilityRole="button"
            accessibilityLabel={t("common.close", lang)}
          >
            <Text style={[styles.searchCloseBtnText, { color: colors.textSecondary }]}>
              {t("common.close", lang)}
            </Text>
          </TouchableOpacity>
        </View>
        <Text style={[styles.searchCount, { color: colors.textTertiary }]}>
          {searchQuery ? t("reader.result_count", lang, { count: searchResults.length }) : ""}
        </Text>
        <ScrollView style={styles.searchResults}>
          {searchResults.map((r) => (
            <TouchableOpacity
              key={r.index}
              style={[styles.searchResultItem, { backgroundColor: colors.surfaceVariant }]}
              onPress={() => jumpFromSearch(r.index)}
              accessibilityRole="button"
              accessibilityLabel={`${t("reader.go_to_sentence", lang)} ${r.index + 1}`}
            >
              <Text style={[styles.searchResultIndex, { color: colors.primary }]}>{t("annotations.sentence_label", lang, { num: r.index + 1 })}</Text>
              <Text style={[styles.searchResultText, { color: colors.text }]} numberOfLines={2}>{r.text}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>
    </Modal>

    {/* Note editor modal */}
    <Modal visible={noteModalVisible} transparent animationType="fade" onRequestClose={() => setNoteModalVisible(false)}>
      <TouchableOpacity style={styles.jumpBackdrop} activeOpacity={1} onPress={() => setNoteModalVisible(false)}>
        <View style={[styles.noteSheet, { backgroundColor: colors.surface }]} onStartShouldSetResponder={() => true}>
          <Text style={[styles.jumpTitle, { color: colors.text }]}>
            {t("reader.note_title", lang, { num: index + 1 })}
          </Text>
          <Text style={[styles.noteSentencePreview, { color: colors.textSecondary }]} numberOfLines={3}>
            {sentence}
          </Text>
          <TextInput
            style={[styles.noteInput, { borderColor: colors.border, color: colors.text, backgroundColor: colors.background }]}
            value={noteText}
            onChangeText={setNoteText}
            placeholder={t("reader.note_placeholder", lang)}
            placeholderTextColor={colors.textHint}
            multiline
            autoFocus
            accessibilityLabel={t("reader.note_placeholder", lang)}
          />
          <View style={styles.noteActions}>
            <TouchableOpacity
              style={[styles.jumpGoBtn, { backgroundColor: colors.controlBg, flex: 1, marginRight: 8 }]}
              onPress={() => setNoteModalVisible(false)}
              accessibilityRole="button"
              accessibilityLabel={t("common.cancel", lang)}
            >
              <Text style={[styles.jumpGoBtnText, { color: colors.textSecondary }]}>
                {t("common.cancel", lang)}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.jumpGoBtn, { backgroundColor: colors.primary, flex: 1 }]}
              onPress={saveNoteAndClose}
              accessibilityRole="button"
              accessibilityLabel={t("common.save", lang)}
            >
              <Text style={[styles.jumpGoBtnText, { color: colors.onPrimary }]}>
                {t("common.save", lang)}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </TouchableOpacity>
    </Modal>

    {/* Toast overlay */}
    {toastMsg && (
      <Animated.View style={{ position: "absolute", top: 50, alignSelf: "center", backgroundColor: colors.surface, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 20, opacity: toastAnim, zIndex: 100, shadowOpacity: 0.1, shadowRadius: 8, elevation: 4, shadowColor: colors.shadow }}>
        <Text style={{ color: colors.text, fontSize: 14 }}>{toastMsg}</Text>
      </Animated.View>
    )}
    </>
  );
}

// --- Menu item component ---

function MenuItem({ label, onPress, colors, secondary, destructive, icon }) {
  return (
    <TouchableOpacity
      style={styles.menuItem}
      onPress={onPress}
      activeOpacity={0.65}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <View style={styles.menuItemRow}>
        {icon && <Ionicons name={icon} size={20} color={destructive ? colors.destructive : colors.textSecondary} style={{ marginRight: 12 }} />}
        <Text style={[styles.menuItemText, { color: destructive ? colors.destructive : (secondary ? colors.textSecondary : colors.text) }]}>
          {label}
        </Text>
      </View>
    </TouchableOpacity>
  );
}

// --- Styles (structural only — colors applied inline) ---

const styles = StyleSheet.create({
  container: { flex: 1 },
  loadingContainer: { justifyContent: "center", alignItems: "center" },
  progressBarTrack: { height: 5 },
  progressBarFill: { height: 5 },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 6,
  },
  topRowLandscape: {
    paddingTop: 4,
    paddingBottom: 2,
    paddingHorizontal: 32,
  },
  actionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  counter: { fontSize: 14, fontVariant: ["tabular-nums"] },
  sentenceArea: { flex: 1, paddingHorizontal: 28 },
  sentenceAreaLandscape: { paddingHorizontal: 48 },
  sentenceContent: { flexGrow: 1, justifyContent: "center", paddingVertical: 40 },
  sentence: { textAlign: "left" },
  noteIndicator: { marginTop: 16, padding: 12, borderRadius: 8 },
  noteText: { fontSize: 13, fontStyle: "italic" },
  navRow: { flexDirection: "row", paddingHorizontal: 20, paddingTop: 12, gap: 12 },
  navRowLandscape: { paddingHorizontal: 48 },
  navBtn: { flex: 1, borderRadius: 14, paddingVertical: 12, alignItems: "center" },
  navBtnText: { fontSize: 18, fontWeight: "700" },
  focusTapRow: { flexDirection: "row", height: 80 },
  focusTapLeft: { flex: 1 },
  focusTapCenter: { flex: 1, justifyContent: "center", alignItems: "center" },
  focusTapRight: { flex: 1 },
  focusExitHint: { fontSize: 12 },
  jumpBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.4)", justifyContent: "center", alignItems: "center" },
  jumpSheet: { borderRadius: 20, padding: 28, width: 260, alignItems: "center" },
  jumpTitle: { fontSize: 18, fontWeight: "600", marginBottom: 16 },
  jumpInput: {
    width: "100%", fontSize: 24, textAlign: "center",
    borderWidth: 1, borderRadius: 12, paddingVertical: 12, paddingHorizontal: 16,
  },
  jumpRange: { fontSize: 13, marginTop: 8, marginBottom: 20 },
  jumpGoBtn: { borderRadius: 12, paddingVertical: 14, paddingHorizontal: 48 },
  jumpGoBtnText: { fontSize: 16, fontWeight: "700", textAlign: "center" },
  menuBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.4)", justifyContent: "flex-end" },
  menuSheet: { borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingTop: 12, paddingBottom: 32, paddingHorizontal: 8 },
  menuItem: { paddingVertical: 14, paddingHorizontal: 20, borderRadius: 10 },
  menuItemText: { fontSize: 16 },
  menuDivider: { height: 1, marginHorizontal: 20, marginVertical: 4 },
  searchContainer: { flex: 1, paddingTop: 60 },
  searchHeader: { flexDirection: "row", paddingHorizontal: 16, gap: 10 },
  searchInput: { flex: 1, fontSize: 16, borderWidth: 1, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 10 },
  searchCloseBtn: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10, justifyContent: "center" },
  searchCloseBtnText: { fontSize: 14, fontWeight: "600" },
  searchCount: { fontSize: 13, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 4 },
  searchResults: { flex: 1, paddingHorizontal: 16 },
  searchResultItem: { padding: 12, borderRadius: 10, marginBottom: 8 },
  searchResultIndex: { fontSize: 12, fontWeight: "700", marginBottom: 4 },
  searchResultText: { fontSize: 14 },
  noteSheet: { borderRadius: 20, padding: 24, width: 300 },
  noteSentencePreview: { fontSize: 13, marginBottom: 12 },
  noteInput: {
    width: "100%", fontSize: 15, borderWidth: 1, borderRadius: 10,
    paddingHorizontal: 14, paddingVertical: 10, minHeight: 80, textAlignVertical: "top",
  },
  noteActions: { flexDirection: "row", marginTop: 16 },
  navBtnContent: { flexDirection: "row", alignItems: "center", gap: 6 },
  iconBtn: { width: 44, height: 44, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  menuSectionHeader: { fontSize: 11, fontWeight: "700", letterSpacing: 0.5, textTransform: "uppercase", paddingHorizontal: 20, paddingTop: 16, paddingBottom: 4 },
  menuItemRow: { flexDirection: "row", alignItems: "center" },
  presTapArea: { flex: 1, justifyContent: "center", alignItems: "center" },
  presHint: { position: "absolute", paddingHorizontal: 20, paddingVertical: 12, borderRadius: 16, shadowOpacity: 0.1, shadowRadius: 8, elevation: 4 },
  presHintText: { fontSize: 15, fontWeight: "600" },
  presExitBtn: { position: "absolute", top: 12, right: 12, width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
});
