// Color system — navy/blue palette. Green (#10B981) only for success states
// (completed goals, finished documents, streaks).

export const themes = {
  light: {
    primary:          "#2C3E6B",     // deep navy blue
    primaryLight:     "#E8ECF8",     // soft blue-tinted white
    primaryAccent:    "#4A6CF7",     // bright blue for interactive elements
    primaryContainer: "#E8ECF8",
    onPrimary:        "#ffffff",
    background:       "#F8F9FC",     // near white, neutral
    surface:          "#FFFFFF",     // cards, sheets
    surfaceVariant:   "#F1F3F8",
    text:             "#1A1D2E",     // near black
    textSecondary:    "#6B7280",     // gray for subtitles
    textTertiary:     "#9CA3AF",     // muted for metadata
    textHint:         "#D1D5DB",
    disabled:         "#E5E7EB",
    disabledText:     "#9CA3AF",
    border:           "#E5E7EB",     // subtle dividers
    shadow:           "#000",
    controlBg:        "#F1F3F8",
    overlay:          "rgba(248,249,252,0.93)",
    statusBar:        "dark-content",
    destructive:      "#EF4444",     // red for delete/clear
    success:          "#10B981",     // green ONLY for completion states
    chartBarDefault:  "#E5E7EB",     // bars below goal
    chartBarGoal:     "#10B981",     // bars at/above goal
  },

  dark: {
    primary:          "#7B93DB",
    primaryLight:     "#1E2336",
    primaryAccent:    "#4A6CF7",
    primaryContainer: "#1E2336",
    onPrimary:        "#0F1117",
    background:       "#0F1117",     // dark bg
    surface:          "#1A1D2E",     // dark cards
    surfaceVariant:   "#232738",
    text:             "#F1F5F9",     // light text
    textSecondary:    "#94A3B8",
    textTertiary:     "#64748B",
    textHint:         "#475569",
    disabled:         "#2D3748",
    disabledText:     "#475569",
    border:           "#2D3748",
    shadow:           "#000",
    controlBg:        "#232738",
    overlay:          "rgba(15,17,23,0.93)",
    statusBar:        "light-content",
    destructive:      "#EF4444",
    success:          "#10B981",
    chartBarDefault:  "#2D3748",
    chartBarGoal:     "#10B981",
  },

  sepia: {
    primary:          "#6B5B3E",
    primaryLight:     "#F5EFE4",
    primaryAccent:    "#8B7355",
    primaryContainer: "#F5EFE4",
    onPrimary:        "#ffffff",
    background:       "#F8F0E3",
    surface:          "#FDFAF4",
    surfaceVariant:   "#F0E4D0",
    text:             "#3A2E1A",
    textSecondary:    "#6B5C3E",
    textTertiary:     "#8A7C60",
    textHint:         "#B0A68E",
    disabled:         "#E8DCC8",
    disabledText:     "#B0A68E",
    border:           "#D4C8AE",
    shadow:           "#000",
    controlBg:        "#F0E4D0",
    overlay:          "rgba(248,240,227,0.93)",
    statusBar:        "dark-content",
    destructive:      "#C0392B",
    success:          "#10B981",
    chartBarDefault:  "#D4C8AE",
    chartBarGoal:     "#10B981",
  },

  highContrast: {
    primary:          "#000000",
    primaryLight:     "#F0F0F0",
    primaryAccent:    "#0000EE",
    primaryContainer: "#FFFF00",
    onPrimary:        "#ffffff",
    background:       "#FFFFFF",
    surface:          "#FFFFFF",
    surfaceVariant:   "#F0F0F0",
    text:             "#000000",
    textSecondary:    "#000000",
    textTertiary:     "#333333",
    textHint:         "#666666",
    disabled:         "#CCCCCC",
    disabledText:     "#666666",
    border:           "#000000",
    shadow:           "#000",
    controlBg:        "#E0E0E0",
    overlay:          "rgba(255,255,255,0.95)",
    statusBar:        "dark-content",
    destructive:      "#CC0000",
    success:          "#008000",
    chartBarDefault:  "#CCCCCC",
    chartBarGoal:     "#008000",
  },
};

export const themeNames = {
  light: "Light",
  dark: "Dark",
  sepia: "Sepia",
  highContrast: "High Contrast",
};
