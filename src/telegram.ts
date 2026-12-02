interface TelegramWebApp {
  initData: string;
  initDataUnsafe?: {
    user?: {
      id: number;
      first_name?: string;
      last_name?: string;
      username?: string;
      language_code?: string;
    };
  };
  colorScheme?: "light" | "dark";
  themeParams?: Record<string, string>;
  ready: () => void;
  expand: () => void;
  HapticFeedback?: {
    impactOccurred: (style: "light" | "medium" | "heavy") => void;
    notificationOccurred: (type: "error" | "success" | "warning") => void;
  };
}

declare global {
  interface Window {
    Telegram?: {
      WebApp?: TelegramWebApp;
    };
  }
}

const THEME_KEY = "restoran_theme";

export function getTelegramWebApp(): TelegramWebApp | null {
  return window.Telegram?.WebApp ?? null;
}

export function applyTheme(theme: "light" | "dark"): void {
  const root = document.documentElement;
  if (theme === "dark") {
    root.classList.add("dark");
  } else {
    root.classList.remove("dark");
  }
  root.setAttribute("data-theme", theme);
}

export function getCurrentTheme(): "light" | "dark" {
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

export function toggleAppTheme(): "light" | "dark" {
  const next = getCurrentTheme() === "dark" ? "light" : "dark";
  localStorage.setItem(THEME_KEY, next);
  applyTheme(next);
  triggerHaptic("light");
  return next;
}

export function initTelegramApp(): void {
  const tg = getTelegramWebApp();
  const saved = localStorage.getItem(THEME_KEY);
  const scheme: "light" | "dark" =
    saved === "dark" || saved === "light"
      ? saved
      : tg?.colorScheme === "dark"
        ? "dark"
        : "light";
  applyTheme(scheme);
  if (!tg) return;
  tg.ready();
  tg.expand();
}

export function getInitData(): string {
  return getTelegramWebApp()?.initData ?? "";
}

export function triggerHaptic(type: "light" | "success" | "error" = "light"): void {
  const hf = getTelegramWebApp()?.HapticFeedback;
  if (!hf) return;
  if (type === "light") {
    hf.impactOccurred("light");
  } else {
    hf.notificationOccurred(type);
  }
}
