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

export function getTelegramWebApp(): TelegramWebApp | null {
  return window.Telegram?.WebApp ?? null;
}

export function initTelegramApp(): void {
  const tg = getTelegramWebApp();
  const scheme = tg?.colorScheme === "dark" ? "dark" : "light";
  document.documentElement.setAttribute("data-theme", scheme);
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
