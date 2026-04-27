import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import { themes } from "../utils/themes";
import { getSettings, updateSettings } from "../utils/settings";

const ThemeContext = createContext(null);

export function ThemeProvider({ children }) {
  const [themeKey, setThemeKey] = useState("light");
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getSettings().then((s) => {
      setThemeKey(s.theme || "light");
      setSettings(s);
      setLoading(false);
    });
  }, []);

  const colors = themes[themeKey] || themes.light;

  const setTheme = useCallback(async (key) => {
    setThemeKey(key);
    const updated = await updateSettings({ theme: key });
    setSettings(updated);
  }, []);

  const updateSetting = useCallback(async (partial) => {
    const updated = await updateSettings(partial);
    if (partial.theme) setThemeKey(partial.theme);
    setSettings(updated);
    return updated;
  }, []);

  const value = {
    themeKey,
    colors,
    settings,
    loading,
    setTheme,
    updateSetting,
  };

  return (
    <ThemeContext.Provider value={value}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used within ThemeProvider");
  return ctx;
}
