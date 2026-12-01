export interface SavedCard {
  id: string;
  label: string;
  masked: string;
  last4: string;
}

const CARDS_KEY = "restoran_saved_cards";

export function loadSavedCards(): SavedCard[] {
  try {
    const raw = localStorage.getItem(CARDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCards(cards: SavedCard[]): void {
  localStorage.setItem(CARDS_KEY, JSON.stringify(cards));
}

export function formatCardInput(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 16);
  return digits.replace(/(\d{4})(?=\d)/g, "$1 ");
}

export function addSavedCard(rawNumber: string, label?: string): SavedCard {
  const digits = rawNumber.replace(/\D/g, "");
  if (digits.length !== 16) {
    throw new Error("Karta raqami 16 ta raqamdan iborat bo'lishi kerak.");
  }
  const first4 = digits.slice(0, 4);
  const last4 = digits.slice(-4);
  const detectedType = first4.startsWith("9860")
    ? "Humo"
    : first4.startsWith("8600") || first4.startsWith("5614")
      ? "Uzcard"
      : "Karta";

  const card: SavedCard = {
    id: `${Date.now()}_${last4}`,
    label: (label || "").trim() || detectedType,
    masked: `${first4} •••• •••• ${last4}`,
    last4,
  };
  const next = [card, ...loadSavedCards()];
  saveCards(next);
  return card;
}

export function removeSavedCard(id: string): SavedCard[] {
  const next = loadSavedCards().filter((c) => c.id !== id);
  saveCards(next);
  return next;
}
