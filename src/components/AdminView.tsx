import { useCallback, useEffect, useState } from "react";
import { Plus, RefreshCw, Store, Trash2, UtensilsCrossed } from "lucide-react";
import { api, ApiError } from "../api";
import { triggerHaptic } from "../telegram";
import type { MenuCategory, Order, OrderStatus, Restaurant } from "../types";
import { formatDateTime, formatPrice, ORDER_STATUS_META } from "../utils/format";

interface AdminViewProps {
  restaurants: Restaurant[];
  onDataChanged: () => void;
}

type AdminSection = "orders" | "menu" | "restaurants";

const NEXT_STATUS_ACTIONS: Partial<Record<OrderStatus, { label: string; next: OrderStatus }[]>> = {
  NEW: [
    { label: "Qabul qilish", next: "ACCEPTED" },
    { label: "Bekor qilish", next: "CANCELLED" },
  ],
  ACCEPTED: [
    { label: "Tayyorlash", next: "PREPARING" },
    { label: "Bekor qilish", next: "CANCELLED" },
  ],
  PREPARING: [
    { label: "Yo'lga chiqarish", next: "ON_THE_WAY" },
    { label: "Bekor qilish", next: "CANCELLED" },
  ],
  ON_THE_WAY: [{ label: "Yetkazildi", next: "DELIVERED" }],
};

export function AdminView({ restaurants, onDataChanged }: AdminViewProps) {
  const [section, setSection] = useState<AdminSection>("orders");
  const [selectedRestId, setSelectedRestId] = useState<number>(restaurants[0]?.id ?? 0);
  const [error, setError] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  // Orders state
  const [orders, setOrders] = useState<Order[]>([]);
  const [statusFilter, setStatusFilter] = useState<OrderStatus | "ALL">("ALL");
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [courierInputs, setCourierInputs] = useState<Record<number, string>>({});

  // Menu state
  const [menuCategories, setMenuCategories] = useState<MenuCategory[]>([]);
  const [catName, setCatName] = useState("");
  const [prodCatId, setProdCatId] = useState<number>(0);
  const [prodName, setProdName] = useState("");
  const [prodPrice, setProdPrice] = useState("");
  const [prodDesc, setProdDesc] = useState("");
  const [prodImg, setProdImg] = useState("");

  // New Restaurant state
  const [restName, setRestName] = useState("");
  const [restDesc, setRestDesc] = useState("");
  const [restFee, setRestFee] = useState("10000");
  const [restMin, setRestMin] = useState("30000");
  const [restNotifyChatId, setRestNotifyChatId] = useState("");

  useEffect(() => {
    if (!selectedRestId && restaurants.length > 0) {
      setSelectedRestId(restaurants[0].id);
    }
  }, [restaurants, selectedRestId]);

  const loadStaffOrders = useCallback(async () => {
    if (!selectedRestId) return;
    setOrdersLoading(true);
    setError(null);
    try {
      const list = await api.getStaffOrders(
        selectedRestId,
        statusFilter === "ALL" ? undefined : statusFilter
      );
      setOrders(list);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Buyurtmalarni yuklashda xatolik");
    } finally {
      setOrdersLoading(false);
    }
  }, [selectedRestId, statusFilter]);

  const loadMenu = useCallback(async () => {
    if (!selectedRestId) return;
    try {
      const data = await api.getRestaurantMenu(selectedRestId);
      setMenuCategories(data);
      if (data.length > 0 && !data.some((c) => c.id === prodCatId)) {
        setProdCatId(data[0].id);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Menyuni yuklashda xatolik");
    }
  }, [selectedRestId, prodCatId]);

  useEffect(() => {
    if (section === "orders") {
      void loadStaffOrders();
    } else if (section === "menu") {
      void loadMenu();
    }
  }, [section, loadStaffOrders, loadMenu]);

  const handleOrderStatus = async (orderId: number, next: OrderStatus) => {
    setError(null);
    try {
      const updated = await api.updateOrderStatus(
        orderId,
        next,
        next === "CANCELLED" ? "Admin tomonidan bekor qilindi" : undefined
      );
      triggerHaptic("success");
      setOrders((prev) => prev.map((o) => (o.id === orderId ? updated : o)));
    } catch (err) {
      triggerHaptic("error");
      setError(err instanceof ApiError ? err.message : "Statusni o'zgartirib bo'lmadi");
    }
  };

  const handleAssignCourier = async (orderId: number) => {
    const raw = (courierInputs[orderId] ?? "").trim();
    const courierId = Number(raw);
    if (!courierId) {
      setError("Kuryer ID ni kiriting (musbat son).");
      return;
    }
    setError(null);
    try {
      const updated = await api.assignCourier(orderId, courierId);
      triggerHaptic("success");
      setOrders((prev) => prev.map((o) => (o.id === orderId ? updated : o)));
      setInfoMsg(`Buyurtma #${orderId} ga kuryer #${courierId} biriktirildi.`);
    } catch (err) {
      triggerHaptic("error");
      setError(err instanceof ApiError ? err.message : "Kuryer biriktirishda xatolik");
    }
  };

  const handleCreateRestaurant = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMsg(null);
    try {
      const created = await api.createRestaurant({
        name: restName.trim(),
        description: restDesc.trim() || undefined,
        delivery_fee: Number(restFee) || 0,
        min_order_amount: Number(restMin) || 0,
        notify_chat_id: restNotifyChatId.trim() ? Number(restNotifyChatId.trim()) : undefined,
      });
      setRestName("");
      setRestDesc("");
      setRestNotifyChatId("");
      setSelectedRestId(created.id);
      triggerHaptic("success");
      setInfoMsg(`"${created.name}" restorani yaratildi.`);
      onDataChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Restoran yaratishda xatolik");
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRestId || !catName.trim()) return;
    setError(null);
    try {
      await api.createCategory({ restaurant_id: selectedRestId, name: catName.trim() });
      setCatName("");
      triggerHaptic("success");
      await loadMenu();
      onDataChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Kategoriya yaratishda xatolik");
    }
  };

  const handleDeleteCategory = async (categoryId: number) => {
    setError(null);
    try {
      await api.deleteCategory(categoryId);
      triggerHaptic("light");
      await loadMenu();
      onDataChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Kategoriyani o'chirishda xatolik");
    }
  };

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRestId || !prodCatId || !prodName.trim()) return;
    setError(null);
    try {
      await api.createProduct({
        restaurant_id: selectedRestId,
        category_id: prodCatId,
        name: prodName.trim(),
        price: Number(prodPrice) || 0,
        description: prodDesc.trim() || undefined,
        image_url: prodImg.trim() || undefined,
      });
      setProdName("");
      setProdPrice("");
      setProdDesc("");
      setProdImg("");
      triggerHaptic("success");
      await loadMenu();
      onDataChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Mahsulot qo'shishda xatolik");
    }
  };

  const handleToggleProduct = async (productId: number, current: boolean) => {
    try {
      await api.toggleProductAvailability(productId, !current);
      await loadMenu();
      onDataChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Holatni o'zgartirishda xatolik");
    }
  };

  const handleDeleteProduct = async (productId: number) => {
    try {
      await api.deleteProduct(productId);
      await loadMenu();
      onDataChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Mahsulotni o'chirishda xatolik");
    }
  };

  return (
    <div className="page-content">
      <div className="page-header-row">
        <h2>Admin Panel</h2>
      </div>

      <div className="segmented admin-tabs">
        <button
          type="button"
          className={section === "orders" ? "active" : ""}
          onClick={() => setSection("orders")}
        >
          Buyurtmalar
        </button>
        <button
          type="button"
          className={section === "menu" ? "active" : ""}
          onClick={() => setSection("menu")}
        >
          Menyu
        </button>
        <button
          type="button"
          className={section === "restaurants" ? "active" : ""}
          onClick={() => setSection("restaurants")}
        >
          Restoranlar
        </button>
      </div>

      {restaurants.length > 0 && section !== "restaurants" && (
        <div className="form-group">
          <select
            value={selectedRestId}
            onChange={(e) => setSelectedRestId(Number(e.target.value))}
          >
            {restaurants.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </div>
      )}

      {error && <div className="error-banner">{error}</div>}
      {infoMsg && <div className="success-banner">{infoMsg}</div>}

      {section === "orders" && (
        <div className="stack-form">
          <div className="admin-filter-row">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as OrderStatus | "ALL")}
            >
              <option value="ALL">Barcha holatlar</option>
              <option value="NEW">Yangi (NEW)</option>
              <option value="ACCEPTED">Qabul qilingan</option>
              <option value="PREPARING">Tayyorlanmoqda</option>
              <option value="ON_THE_WAY">Yo'lda</option>
              <option value="DELIVERED">Yetkazildi</option>
              <option value="CANCELLED">Bekor qilingan</option>
            </select>
            <button type="button" className="icon-btn" onClick={() => void loadStaffOrders()}>
              <RefreshCw size={18} className={ordersLoading ? "spin" : ""} />
            </button>
          </div>

          {!selectedRestId ? (
            <div className="empty-state">
              <Store size={36} />
              <p>Avval "Restoranlar" bo'limidan restoran qo'shing.</p>
            </div>
          ) : orders.length === 0 ? (
            <div className="empty-state">
              <p>Buyurtmalar topilmadi.</p>
            </div>
          ) : (
            orders.map((order) => {
              const meta = ORDER_STATUS_META[order.status];
              const actions = NEXT_STATUS_ACTIONS[order.status] ?? [];
              return (
                <div key={order.id} className="card stack-form">
                  <div className="page-header-row">
                    <strong>Buyurtma #{order.id}</strong>
                    <span
                      className="status-badge"
                      style={{ color: meta.color, backgroundColor: meta.bg }}
                    >
                      {meta.label}
                    </span>
                  </div>
                  <div className="muted">{formatDateTime(order.created_at)}</div>
                  <div className="order-items">
                    {order.items.map((i) => (
                      <div key={i.id} className="order-item-line">
                        <span>
                          {i.product_name} × {i.quantity}
                        </span>
                        <span>{formatPrice(i.unit_price * i.quantity)}</span>
                      </div>
                    ))}
                  </div>
                  <div className="order-meta-list">
                    <div>
                      <strong>Jami:</strong> {formatPrice(order.total)} ({order.payment_method})
                    </div>
                    <div>
                      <strong>Tel:</strong> {order.phone}
                    </div>
                    <div>
                      <strong>Manzil:</strong> {order.address_text}
                    </div>
                    {order.courier_id && (
                      <div>
                        <strong>Kuryer ID:</strong> #{order.courier_id}
                      </div>
                    )}
                  </div>

                  {actions.length > 0 && (
                    <div className="admin-actions-row">
                      {actions.map((act) => (
                        <button
                          key={act.next}
                          type="button"
                          className={act.next === "CANCELLED" ? "btn-danger" : "btn-primary"}
                          style={{ flex: 1, padding: "9px 10px", fontSize: 13 }}
                          onClick={() => void handleOrderStatus(order.id, act.next)}
                        >
                          {act.label}
                        </button>
                      ))}
                    </div>
                  )}

                  {order.status !== "DELIVERED" && order.status !== "CANCELLED" && (
                    <div className="admin-courier-row">
                      <input
                        type="number"
                        placeholder="Kuryer user ID"
                        value={courierInputs[order.id] ?? ""}
                        onChange={(e) =>
                          setCourierInputs((p) => ({ ...p, [order.id]: e.target.value }))
                        }
                      />
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={() => void handleAssignCourier(order.id)}
                      >
                        Biriktirish
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {section === "menu" && (
        <div className="stack-form">
          {!selectedRestId ? (
            <div className="empty-state">
              <UtensilsCrossed size={36} />
              <p>Avval restoran yarating.</p>
            </div>
          ) : (
            <>
              <div className="card stack-form">
                <h3>Yangi kategoriya</h3>
                <form onSubmit={handleCreateCategory} className="admin-courier-row">
                  <input
                    type="text"
                    placeholder="Kategoriya nomi (masalan: Ichimliklar)"
                    value={catName}
                    onChange={(e) => setCatName(e.target.value)}
                    required
                  />
                  <button type="submit" className="btn-primary" style={{ padding: "10px 14px" }}>
                    <Plus size={16} />
                  </button>
                </form>
              </div>

              {menuCategories.length > 0 && (
                <div className="card stack-form">
                  <h3>Yangi mahsulot</h3>
                  <form onSubmit={handleCreateProduct} className="stack-form">
                    <select
                      value={prodCatId}
                      onChange={(e) => setProdCatId(Number(e.target.value))}
                    >
                      {menuCategories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      placeholder="Taom nomi"
                      value={prodName}
                      onChange={(e) => setProdName(e.target.value)}
                      required
                    />
                    <input
                      type="number"
                      min={0}
                      placeholder="Narxi (so'm)"
                      value={prodPrice}
                      onChange={(e) => setProdPrice(e.target.value)}
                      required
                    />
                    <input
                      type="text"
                      placeholder="Tavsif (ixtiyoriy)"
                      value={prodDesc}
                      onChange={(e) => setProdDesc(e.target.value)}
                    />
                    <input
                      type="url"
                      placeholder="Rasm URL (ixtiyoriy)"
                      value={prodImg}
                      onChange={(e) => setProdImg(e.target.value)}
                    />
                    <button type="submit" className="btn-primary">
                      Mahsulot qo'shish
                    </button>
                  </form>
                </div>
              )}

              {menuCategories.map((cat) => (
                <div key={cat.id} className="card stack-form">
                  <div className="page-header-row">
                    <strong>{cat.name}</strong>
                    <button
                      type="button"
                      className="icon-btn danger"
                      onClick={() => void handleDeleteCategory(cat.id)}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                  {cat.products.length === 0 ? (
                    <div className="muted">Mahsulotlar yo'q</div>
                  ) : (
                    cat.products.map((p) => (
                      <div key={p.id} className="address-row">
                        <div>
                          <div style={{ fontWeight: 600, fontSize: 14 }}>{p.name}</div>
                          <div className="muted">{formatPrice(p.price)}</div>
                        </div>
                        <div className="address-actions">
                          <button
                            type="button"
                            className="btn-secondary"
                            style={{ padding: "5px 10px", fontSize: 12 }}
                            onClick={() => void handleToggleProduct(p.id, p.is_available)}
                          >
                            {p.is_available ? "Sotuvda" : "Tugagan"}
                          </button>
                          <button
                            type="button"
                            className="icon-btn danger"
                            onClick={() => void handleDeleteProduct(p.id)}
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              ))}
            </>
          )}
        </div>
      )}

      {section === "restaurants" && (
        <div className="stack-form">
          <div className="card stack-form">
            <h3>Yangi restoran qo'shish</h3>
            <form onSubmit={handleCreateRestaurant} className="stack-form">
              <input
                type="text"
                placeholder="Restoran nomi"
                value={restName}
                onChange={(e) => setRestName(e.target.value)}
                required
              />
              <input
                type="text"
                placeholder="Tavsif (ixtiyoriy)"
                value={restDesc}
                onChange={(e) => setRestDesc(e.target.value)}
              />
              <input
                type="number"
                min={0}
                placeholder="Yetkazib berish narxi (so'm)"
                value={restFee}
                onChange={(e) => setRestFee(e.target.value)}
              />
              <input
                type="number"
                min={0}
                placeholder="Minimal buyurtma summasi (so'm)"
                value={restMin}
                onChange={(e) => setRestMin(e.target.value)}
              />
              <input
                type="number"
                placeholder="Telegram notify_chat_id (ixtiyoriy)"
                value={restNotifyChatId}
                onChange={(e) => setRestNotifyChatId(e.target.value)}
              />
              <button type="submit" className="btn-primary">
                Restoran yaratish
              </button>
            </form>
          </div>

          {restaurants.map((r) => (
            <div key={r.id} className="card">
              <div className="page-header-row">
                <strong>{r.name}</strong>
                <span className="muted">#{r.id}</span>
              </div>
              {r.description && <div className="muted">{r.description}</div>}
              <div className="muted" style={{ marginTop: 4 }}>
                Yetkazish: {formatPrice(r.delivery_fee)} • Min: {formatPrice(r.min_order_amount)}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
