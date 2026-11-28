import { useEffect, useState } from "react";
import { ChevronDown, ChevronUp, ClipboardList, RefreshCw } from "lucide-react";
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

  // Faol buyurtma bo'lsa, holatini har 6 soniyada yangilab turish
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
      <div className="empty-state">
        <ClipboardList size={40} />
        <p>Buyurtmalarni ko'rish uchun avval tizimga kiring.</p>
      </div>
    );
  }

  return (
    <div className="page-content">
      <div className="page-header-row">
        <h2>Buyurtmalarim</h2>
        <button type="button" className="icon-btn" onClick={() => void loadOrders()}>
          <RefreshCw size={18} className={loading ? "spin" : ""} />
        </button>
      </div>

      {error && <div className="error-banner">{error}</div>}

      {loading && orders.length === 0 ? (
        <div className="loading-box">Yuklanmoqda...</div>
      ) : orders.length === 0 ? (
        <div className="empty-state">
          <ClipboardList size={40} />
          <p>Hali buyurtmalar yo'q.</p>
        </div>
      ) : (
        <div className="orders-list">
          {orders.map((order) => {
            const meta = ORDER_STATUS_META[order.status];
            const isExpanded = expandedId === order.id;
            return (
              <div key={order.id} className="order-card">
                <button
                  type="button"
                  className="order-card-head"
                  onClick={() => setExpandedId(isExpanded ? null : order.id)}
                >
                  <div>
                    <div className="order-id">Buyurtma #{order.id}</div>
                    <div className="muted">{formatDateTime(order.created_at)}</div>
                  </div>
                  <div className="order-head-right">
                    <span
                      className="status-badge"
                      style={{ color: meta.color, backgroundColor: meta.bg }}
                    >
                      {meta.label}
                    </span>
                    <span className="order-total">{formatPrice(order.total)}</span>
                    {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                  </div>
                </button>

                {isExpanded && (
                  <div className="order-card-body">
                    <div className="order-items">
                      {order.items.map((item) => (
                        <div key={item.id} className="order-item-line">
                          <span>
                            {item.product_name} × {item.quantity}
                          </span>
                          <span>{formatPrice(item.unit_price * item.quantity)}</span>
                        </div>
                      ))}
                      <div className="order-item-line muted">
                        <span>Yetkazib berish</span>
                        <span>{formatPrice(order.delivery_fee)}</span>
                      </div>
                    </div>

                    <div className="order-meta-list">
                      <div>
                        <strong>To'lov:</strong> {PAYMENT_METHOD_LABEL[order.payment_method]}
                      </div>
                      <div>
                        <strong>Manzil:</strong> {order.address_text}
                      </div>
                      <div>
                        <strong>Telefon:</strong> {order.phone}
                      </div>
                      {order.comment && (
                        <div>
                          <strong>Izoh:</strong> {order.comment}
                        </div>
                      )}
                      {order.cancel_reason && (
                        <div className="warn-text">
                          <strong>Bekor sababi:</strong> {order.cancel_reason}
                        </div>
                      )}
                    </div>

                    {order.status_logs.length > 0 && (
                      <div className="timeline">
                        {order.status_logs.map((log) => (
                          <div key={log.id} className="timeline-row">
                            <span className="timeline-dot" />
                            <span>{ORDER_STATUS_META[log.status].label}</span>
                            <span className="muted">{formatDateTime(log.created_at)}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    {order.status === "NEW" && (
                      <button
                        type="button"
                        className="btn-danger btn-full"
                        disabled={cancellingId === order.id}
                        onClick={() => void handleCancel(order.id)}
                      >
                        {cancellingId === order.id
                          ? "Bekor qilinmoqda..."
                          : "Buyurtmani bekor qilish"}
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
