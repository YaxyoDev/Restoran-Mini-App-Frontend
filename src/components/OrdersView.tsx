import { useEffect, useState } from "react";
import { api, ApiError } from "../api";
import { triggerHaptic } from "../telegram";
import type { Order, OrderStatus } from "../types";
import {
  formatDateTime,
  formatPrice,
  ORDER_STATUS_META,
  PAYMENT_METHOD_LABEL,
} from "../utils/format";

interface OrdersViewProps {
  isAuthenticated: boolean;
  initialSelectedOrderId?: number | null;
}

const ACTIVE_STATUSES: Set<OrderStatus> = new Set([
  "NEW",
  "ACCEPTED",
  "PREPARING",
  "ON_THE_WAY",
]);

export function OrdersView({ isAuthenticated, initialSelectedOrderId }: OrdersViewProps) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(false);
  const [expandedId, setExpandedId] = useState<number | null>(initialSelectedOrderId ?? null);
  const [error, setError] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<number | null>(null);

  const loadOrders = async () => {
    if (!isAuthenticated) return;
    setLoading(true);
    setError(null);
    try {
      const data = await api.getMyOrders(30, 0);
      setOrders(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Buyurtmalarni yuklashda xatolik.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadOrders();
  }, [isAuthenticated]);

  useEffect(() => {
    if (initialSelectedOrderId) {
      setExpandedId(initialSelectedOrderId);
    }
  }, [initialSelectedOrderId]);

  useEffect(() => {
    if (!isAuthenticated) return;
    const activeOrders = orders.filter((o) => ACTIVE_STATUSES.has(o.status));
    if (activeOrders.length === 0) return;

    const timer = window.setInterval(async () => {
      try {
        const updates = await Promise.all(
          activeOrders.map((o) => api.getOrderStatus(o.id).catch(() => null))
        );
        const changed = updates.some(
          (u) => u && activeOrders.find((o) => o.id === u.id)?.status !== u.status
        );
        if (changed) {
          void loadOrders();
        }
      } catch {
        // Polling xatolarini jimgina o'tkazib yuborish
      }
    }, 6000);

    return () => window.clearInterval(timer);
  }, [orders, isAuthenticated]);

  const handleCancel = async (orderId: number) => {
    setCancellingId(orderId);
    setError(null);
    try {
      const updated = await api.cancelOrder(orderId, "Mijoz Mini App orqali bekor qildi");
      triggerHaptic("success");
      setOrders((prev) => prev.map((o) => (o.id === orderId ? updated : o)));
    } catch (err) {
      triggerHaptic("error");
      setError(err instanceof ApiError ? err.message : "Bekor qilib bo'lmadi.");
    } finally {
      setCancellingId(null);
    }
  };

  if (!isAuthenticated) {
    return (
      <div className="py-16 flex flex-col items-center gap-2 text-light-on-surface-variant dark:text-dark-on-surface-variant animate-fade-up">
        <span className="material-symbols-outlined text-[42px] opacity-60">receipt_long</span>
        <p className="text-[14px]">Buyurtmalarni ko'rish uchun avval tizimga kiring.</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 animate-fade-up">
      <header className="pt-2 pb-1 flex items-center justify-between gap-2">
        <h1 className="font-headline text-[24px] font-bold text-light-on-surface dark:text-dark-on-surface">
          Buyurtmalarim
        </h1>
        <button
          type="button"
          aria-label="Yangilash"
          onClick={() => void loadOrders()}
          className="btn-press inline-flex items-center justify-center w-9 h-9 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant"
        >
          <span className={`material-symbols-outlined text-[18px] ${loading ? "animate-spin" : ""}`}>
            refresh
          </span>
        </button>
      </header>

      {error && (
        <div className="rounded-xl bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container px-3 py-2.5 text-[13px] font-medium">
          {error}
        </div>
      )}

      {loading && orders.length === 0 ? (
        <div className="py-14 text-center text-light-on-surface-variant dark:text-dark-on-surface-variant text-[14px]">
          Yuklanmoqda...
        </div>
      ) : orders.length === 0 ? (
        <div className="py-16 flex flex-col items-center gap-2 text-light-on-surface-variant dark:text-dark-on-surface-variant">
          <span className="material-symbols-outlined text-[42px] opacity-60">receipt_long</span>
          <p className="text-[14px]">Hali buyurtmalar yo'q.</p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {orders.map((order) => {
            const meta = ORDER_STATUS_META[order.status];
            const isExpanded = expandedId === order.id;
            return (
              <article
                key={order.id}
                className="rounded-2xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant/60 dark:border-dark-outline-variant/50 shadow-sm overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => setExpandedId(isExpanded ? null : order.id)}
                  className="btn-press w-full p-4 flex items-center justify-between gap-2 text-left"
                >
                  <div className="flex flex-col gap-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[13px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                        #ORD-{order.id}
                      </span>
                      <span
                        className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                        style={{ color: meta.color, backgroundColor: meta.bg }}
                      >
                        {meta.label}
                      </span>
                    </div>
                    <span className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {formatDateTime(order.created_at)}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="font-title text-[15px] font-bold tabular-nums text-light-on-surface dark:text-dark-on-surface">
                      {formatPrice(order.total)}
                    </span>
                    <span
                      className={`material-symbols-outlined text-[20px] text-light-on-surface-variant dark:text-dark-on-surface-variant transition-transform duration-200 ${
                        isExpanded ? "rotate-180" : ""
                      }`}
                    >
                      expand_more
                    </span>
                  </div>
                </button>

                {isExpanded && (
                  <div className="animate-fade-in px-4 pb-4 pt-2 border-t border-light-outline-variant/40 dark:border-dark-outline-variant/40 flex flex-col gap-3.5">
                    <div className="flex flex-col gap-1.5 text-[14px]">
                      {order.items.map((item) => (
                        <div
                          key={item.id}
                          className="flex items-center justify-between text-light-on-surface dark:text-dark-on-surface"
                        >
                          <span>
                            {item.quantity}x {item.product_name}
                          </span>
                          <span className="tabular-nums">
                            {formatPrice(item.unit_price * item.quantity)}
                          </span>
                        </div>
                      ))}
                      <div className="flex items-center justify-between text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant pt-1">
                        <span>Yetkazib berish</span>
                        <span className="tabular-nums">{formatPrice(order.delivery_fee)}</span>
                      </div>
                    </div>

                    <div className="rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container p-3 flex flex-col gap-1.5 text-[12.5px]">
                      <div className="flex items-center gap-2 text-light-on-surface dark:text-dark-on-surface">
                        <span className="material-symbols-outlined text-[16px] text-light-primary dark:text-dark-primary">
                          location_on
                        </span>
                        <span>{order.address_text}</span>
                      </div>
                      <div className="flex items-center gap-2 text-light-on-surface dark:text-dark-on-surface">
                        <span className="material-symbols-outlined text-[16px] text-light-primary dark:text-dark-primary">
                          call
                        </span>
                        <span className="tabular-nums">{order.phone}</span>
                      </div>
                      <div className="flex items-center gap-2 text-light-on-surface dark:text-dark-on-surface">
                        <span className="material-symbols-outlined text-[16px] text-light-primary dark:text-dark-primary">
                          credit_card
                        </span>
                        <span>{PAYMENT_METHOD_LABEL[order.payment_method]}</span>
                      </div>
                      {order.comment && (
                        <div className="text-light-on-surface-variant dark:text-dark-on-surface-variant pt-0.5">
                          Izoh: {order.comment}
                        </div>
                      )}
                      {order.cancel_reason && (
                        <div className="text-light-error dark:text-dark-error font-medium">
                          Bekor sababi: {order.cancel_reason}
                        </div>
                      )}
                    </div>

                    {order.status_logs.length > 0 && (
                      <div className="flex flex-col gap-2 pl-1">
                        <span className="text-[11px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          Buyurtma holati
                        </span>
                        <ol className="relative border-l-2 border-light-outline-variant dark:border-dark-outline-variant ml-2 pl-4 flex flex-col gap-2.5">
                          {order.status_logs.map((log, idx) => (
                            <li key={log.id} className="relative">
                              <span
                                className={`absolute -left-[21px] top-1 w-2.5 h-2.5 rounded-full ${
                                  idx === order.status_logs.length - 1
                                    ? "bg-brand-coral ring-2 ring-light-background dark:ring-dark-surface-container-low"
                                    : "bg-light-outline-variant dark:bg-dark-outline-variant"
                                }`}
                              />
                              <p className="text-[12.5px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                                {ORDER_STATUS_META[log.status].label}
                              </p>
                              <p className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                                {formatDateTime(log.created_at)}
                              </p>
                            </li>
                          ))}
                        </ol>
                      </div>
                    )}

                    {order.status === "NEW" && (
                      <button
                        type="button"
                        disabled={cancellingId === order.id}
                        onClick={() => void handleCancel(order.id)}
                        className="btn-press w-full rounded-xl bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container px-4 py-2.5 flex items-center justify-center gap-1.5 text-[13.5px] font-semibold"
                      >
                        <span className="material-symbols-outlined text-[18px]">cancel</span>
                        <span>
                          {cancellingId === order.id
                            ? "Bekor qilinmoqda..."
                            : "Buyurtmani bekor qilish"}
                        </span>
                      </button>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
