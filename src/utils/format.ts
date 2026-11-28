import type { OrderStatus, PaymentMethod } from "../types";

export function formatPrice(amount: number): string {
  return `${amount.toLocaleString("ru-RU")} so'm`;
}

export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("uz-UZ", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; color: string; bg: string }
> = {
  NEW: { label: "Yangi", color: "#1d4ed8", bg: "#dbeafe" },
  ACCEPTED: { label: "Qabul qilindi", color: "#0369a1", bg: "#e0f2fe" },
  PREPARING: { label: "Tayyorlanmoqda", color: "#b45309", bg: "#fef3c7" },
  ON_THE_WAY: { label: "Yo'lda", color: "#6d28d9", bg: "#ede9fe" },
  DELIVERED: { label: "Yetkazildi", color: "#15803d", bg: "#dcfce7" },
  CANCELLED: { label: "Bekor qilindi", color: "#b91c1c", bg: "#fee2e2" },
};

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  CASH: "Naqd pul",
  CARD_ONLINE: "Onlayn karta",
};
