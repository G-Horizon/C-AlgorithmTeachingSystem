import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

export type AppTheme = "light" | "dark";
export type DemoSpeed = "slow" | "normal" | "fast";

export type AppSettings = {
  theme: AppTheme;
  sidebarCollapsed: boolean;
  demoSpeed: DemoSpeed;
  autoplayVideo: boolean;
};

type AppSettingsContextValue = {
  settings: AppSettings;
  updateSettings: (patch: Partial<AppSettings>) => void;
};

const SETTINGS_KEY = "algorithm-learning:settings:v1";

const DEFAULT_SETTINGS: AppSettings = {
  theme: "light",
  sidebarCollapsed: false,
  demoSpeed: "normal",
  autoplayVideo: false,
};

const SettingsContext = createContext<AppSettingsContextValue | null>(null);

function readSettings(): AppSettings {
  if (typeof window === "undefined") return DEFAULT_SETTINGS;
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    const saved = JSON.parse(raw ?? "null") as Partial<AppSettings> | null;
    const legacySidebarCollapsed = window.localStorage.getItem("algorithm-learning:sidebar-collapsed:v1") === "true";
    return {
      ...DEFAULT_SETTINGS,
      ...saved,
      theme: saved?.theme === "dark" ? "dark" : "light",
      demoSpeed: saved?.demoSpeed === "slow" || saved?.demoSpeed === "fast" ? saved.demoSpeed : "normal",
      sidebarCollapsed: saved?.sidebarCollapsed ?? (raw === null ? legacySidebarCollapsed : DEFAULT_SETTINGS.sidebarCollapsed),
      autoplayVideo: saved?.autoplayVideo === true,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<AppSettings>(readSettings);

  useEffect(() => {
    document.documentElement.dataset.theme = settings.theme;
    try {
      window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // Preferences are optional when storage is unavailable.
    }
  }, [settings]);

  const value = useMemo(
    () => ({
      settings,
      updateSettings: (patch: Partial<AppSettings>) => {
        setSettings((current) => ({ ...current, ...patch }));
      },
    }),
    [settings],
  );

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useAppSettings() {
  const value = useContext(SettingsContext);
  if (!value) throw new Error("useAppSettings must be used inside ThemeProvider");
  return value;
}
