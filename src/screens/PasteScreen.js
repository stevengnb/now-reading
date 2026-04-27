import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Alert,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import * as Clipboard from "expo-clipboard";
import { splitIntoSentences } from "../utils/splitter";
import { saveDocument } from "../utils/storage";
import { useTheme } from "../contexts/ThemeContext";
import { t } from "../utils/i18n";

export default function PasteScreen({ navigation }) {
  const { colors, settings } = useTheme();
  const lang = settings?.appLanguage ?? "id";
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [saving, setSaving] = useState(false);
  const [clipboardHint, setClipboardHint] = useState(false);

  const canSave = title.trim().length > 0 && text.trim().length > 0 && !saving;

  useEffect(() => {
    navigation.setOptions({ title: t("paste.new_document", lang) });
  }, [navigation, lang]);

  // Auto-detect clipboard content on mount
  useEffect(() => {
    async function checkClipboard() {
      try {
        const hasString = await Clipboard.hasStringAsync();
        if (hasString) {
          const content = await Clipboard.getStringAsync();
          if (content && content.trim().length > 50) {
            setClipboardHint(true);
          }
        }
      } catch {
        // Clipboard access may fail silently
      }
    }
    checkClipboard();
  }, []);

  async function handlePasteFromClipboard() {
    try {
      const content = await Clipboard.getStringAsync();
      if (content && content.trim()) {
        setText(content.trim());
        setClipboardHint(false);
      }
    } catch {
      Alert.alert(t("common.error", lang), t("paste.clipboard_error", lang));
    }
  }

  async function handleSave() {
    setSaving(true);
    try {
      const paragraphs = text.split(/\n+/);
      const sentences = splitIntoSentences(paragraphs);
      if (sentences.length === 0) {
        Alert.alert(t("paste.empty_text", lang), t("paste.empty_text_msg", lang));
        return;
      }
      await saveDocument(title.trim(), sentences);
      navigation.goBack();
    } catch (err) {
      Alert.alert(t("common.error", lang), err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={[styles.flex, { backgroundColor: colors.background }]}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      keyboardVerticalOffset={90}
    >
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={[styles.label, { color: colors.textSecondary }]}>
          {t("paste.title_label", lang)}
        </Text>
        <TextInput
          style={[styles.titleInput, { backgroundColor: colors.surfaceVariant, color: colors.text }]}
          value={title}
          onChangeText={setTitle}
          placeholder={t("paste.title_placeholder", lang)}
          placeholderTextColor={colors.textHint}
          returnKeyType="next"
          accessibilityLabel={t("paste.title_label", lang)}
        />

        <Text style={[styles.label, { color: colors.textSecondary }]}>
          {t("paste.text_label", lang)}
        </Text>

        {clipboardHint && !text && (
          <TouchableOpacity
            style={[styles.clipboardHint, { backgroundColor: colors.primaryContainer }]}
            onPress={handlePasteFromClipboard}
            activeOpacity={0.65}
            accessibilityRole="button"
            accessibilityLabel={t("paste.clipboard_hint", lang)}
          >
            <Text style={[styles.clipboardHintText, { color: colors.primary }]}>
              {t("paste.clipboard_hint", lang)}
            </Text>
          </TouchableOpacity>
        )}

        <TextInput
          style={[styles.textArea, { backgroundColor: colors.surfaceVariant, color: colors.text }]}
          value={text}
          onChangeText={setText}
          placeholder={t("paste.text_placeholder", lang)}
          placeholderTextColor={colors.textHint}
          multiline
          textAlignVertical="top"
          scrollEnabled={false}
          accessibilityLabel={t("paste.text_label", lang)}
        />
      </ScrollView>

      <View style={[styles.footer, { backgroundColor: colors.background }]}>
        <TouchableOpacity
          style={[styles.saveBtn, { backgroundColor: canSave ? colors.primary : colors.disabled }]}
          onPress={handleSave}
          disabled={!canSave}
          activeOpacity={0.65}
          accessibilityRole="button"
          accessibilityLabel={saving ? t("paste.saving", lang) : t("paste.save", lang)}
          accessibilityState={{ disabled: !canSave }}
        >
          <Text style={[styles.saveBtnText, { color: canSave ? colors.onPrimary : colors.disabledText }]}>
            {saving ? t("paste.saving", lang) : t("paste.save", lang)}
          </Text>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  container: {
    flex: 1,
  },
  content: {
    padding: 20,
    paddingBottom: 40,
  },
  label: {
    fontSize: 14,
    fontWeight: "600",
    marginBottom: 8,
    marginTop: 8,
  },
  titleInput: {
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    marginBottom: 16,
  },
  clipboardHint: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 10,
    marginBottom: 10,
  },
  clipboardHintText: {
    fontSize: 14,
    fontWeight: "500",
  },
  textArea: {
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    minHeight: 200,
    lineHeight: 22,
  },
  footer: {
    padding: 20,
    paddingBottom: 32,
  },
  saveBtn: {
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: "center",
  },
  saveBtnText: {
    fontSize: 16,
    fontWeight: "600",
  },
});
