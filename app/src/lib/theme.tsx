import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

export type ThemeMode = "light" | "dark";
export const ACCENTS = ["cyan", "amber", "blue", "emerald", "crimson", "violet", "teal"] as const;
export type Accent = (typeof ACCENTS)[number];
export const DEFAULT_THEME: ThemeMode = "dark";
export const DEFAULT_ACCENT: Accent = "cyan";

export function resolveTheme(mode: string | null, accent: string | null) {
  return {
    mode: mode === "light" || mode === "dark" ? mode : DEFAULT_THEME,
    accent: ACCENTS.find((value) => value === accent) ?? DEFAULT_ACCENT,
  };
}

export const ACCENT_SWATCH: Record<Accent, string> = {
  cyan: "oklch(0.64 0.13 215)",
  amber: "oklch(0.62 0.155 62)",
  blue: "oklch(0.56 0.15 250)",
  emerald: "oklch(0.58 0.13 158)",
  crimson: "oklch(0.58 0.17 22)",
  violet: "oklch(0.56 0.14 295)",
  teal: "oklch(0.58 0.12 200)",
};

interface ThemeCtx {
  mode: ThemeMode;
  accent: Accent;
  setMode: (m: ThemeMode) => void;
  toggleMode: () => void;
  setAccent: (a: Accent) => void;
}

const Ctx = createContext<ThemeCtx | null>(null);
const MODE_KEY = "apos.theme";
const ACCENT_KEY = "apos.accent";

function applyDom(mode: ThemeMode, accent: Accent) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.classList.toggle("dark", mode === "dark");
  root.dataset["accent"] = accent;
  root.style.colorScheme = mode;
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<ThemeMode>(DEFAULT_THEME);
  const [accent, setAccentState] = useState<Accent>(DEFAULT_ACCENT);

  useEffect(() => {
    const { mode: storedMode, accent: storedAccent } = resolveTheme(localStorage.getItem(MODE_KEY), localStorage.getItem(ACCENT_KEY));
    setModeState(storedMode);
    setAccentState(storedAccent);
    applyDom(storedMode, storedAccent);
  }, []);

  const setMode = useCallback((m: ThemeMode) => {
    setModeState(m);
    localStorage.setItem(MODE_KEY, m);
    applyDom(m, resolveTheme(null, localStorage.getItem(ACCENT_KEY)).accent);
  }, []);

  const setAccent = useCallback((a: Accent) => {
    setAccentState(a);
    localStorage.setItem(ACCENT_KEY, a);
    applyDom(resolveTheme(localStorage.getItem(MODE_KEY), null).mode, a);
  }, []);

  const value = useMemo<ThemeCtx>(
    () => ({ mode, accent, setMode, setAccent, toggleMode: () => setMode(mode === "dark" ? "light" : "dark") }),
    [mode, accent, setMode, setAccent],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useTheme() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useTheme must be used inside ThemeProvider");
  return ctx;
}
