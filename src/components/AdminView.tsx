import { useCallback, useEffect, useState } from "react";
import { Check, ImagePlus, Pencil, Plus, RefreshCw, Trash2, UtensilsCrossed, X } from "lucide-react";
import { api, ApiError, resolveMediaUrl } from "../api";
import { triggerHaptic } from "../telegram";
import type { MenuCategory, Order, OrderStatus, Product, Restaurant } from "../types";
import { formatDateTime, formatPrice, ORDER_STATUS_META } from "../utils/format";

interface AdminViewProps {
  restaurant: Restaurant | null;
  onDataChanged: () => void;
}

type AdminSection = "orders" | "menu";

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

export function AdminView({ restaurant, onDataChanged }: AdminViewProps) {
  const [section, setSection] = useState<AdminSection>("orders");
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
  const [editingCatId, setEditingCatId] = useState<number | null>(null);
  const [editingCatName, setEditingCatName] = useState("");

  // Create Product state
  const [prodCatId, setProdCatId] = useState<number>(0);
  const [prodName, setProdName] = useState("");
  const [prodPrice, setProdPrice] = useState("");
  const [prodDesc, setProdDesc] = useState("");
  const [prodImgUrl, setProdImgUrl] = useState<string | null>(null);
  const [uploadingImg, setUploadingImg] = useState(false);

  // Edit Product state
  const [editingProdId, setEditingProdId] = useState<number | null>(null);
  const [editProdCatId, setEditProdCatId] = useState<number>(0);
  const [editProdName, setEditProdName] = useState("");
  const [editProdPrice, setEditProdPrice] = useState("");
  const [editProdDesc, setEditProdDesc] = useState("");
  const [editProdImgUrl, setEditProdImgUrl] = useState<string | null>(null);
  const [editUploadingImg, setEditUploadingImg] = useState(false);

  const loadStaffOrders = useCallback(async () => {
    if (!restaurant) return;
    setOrdersLoading(true);
    setError(null);
    try {
      const list = await api.getStaffOrders(
        restaurant.id,
        statusFilter === "ALL" ? undefined : statusFilter
      );
      setOrders(list);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Buyurtmalarni yuklashda xatolik");
    } finally {
      setOrdersLoading(false);
    }
  }, [restaurant, statusFilter]);

  const loadMenu = useCallback(async () => {
    if (!restaurant) return;
    try {
      const data = await api.getAdminMenu(restaurant.id);
      setMenuCategories(data);
      if (data.length > 0 && !data.some((c) => c.id === prodCatId)) {
        setProdCatId(data[0].id);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Menyuni yuklashda xatolik");
    }
  }, [restaurant, prodCatId]);

  useEffect(() => {
    if (section === "orders") {
      void loadStaffOrders();
      const timer = window.setInterval(() => {
        void loadStaffOrders();
      }, 10000);
      return () => window.clearInterval(timer);
    }
    void loadMenu();
    return undefined;
  }, [section, loadStaffOrders, loadMenu]);

  const handleOrderStatus = async (orderId: number, next: OrderStatus) => {
    setError(null);
    try {
      const updated = await api.updateOrderStatus(
        orderId,
        next,
        next === "CANCELLED" ? "Restoran tomonidan bekor qilindi" : undefined
      );
      triggerHaptic("success");
      setOrders((prev) => prev.map((o) => (o.id === orderId ? updated : o)));
    } catch (err) {
      triggerHaptic("error");
      setError(err instanceof ApiError ? err.message : "Statusni o'zgartirib bo'lmaydi");
    }
  };

  const handleAssignCourier = async (orderId: number) => {
    const courierId = Number((courierInputs[orderId] ?? "").trim());
    if (!courierId) {
      setError("Kuryer ID ni kiriting.");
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

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restaurant || !catName.trim()) return;
    setError(null);
    try {
      await api.createCategory({ restaurant_id: restaurant.id, name: catName.trim() });
      setCatName("");
      triggerHaptic("success");
      await loadMenu();
      onDataChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Kategoriya yaratishda xatolik");
    }
  };

  const handleSaveCategoryEdit = async (categoryId: number) => {
    if (!editingCatName.trim()) return;
    setError(null);
    try {
      await api.updateCategory(categoryId, { name: editingCatName.trim() });
      setEditingCatId(null);
      triggerHaptic("success");
      await loadMenu();
      onDataChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Kategoriyani tahrirlashda xatolik");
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

  const handleFileUpload = async (
    file: File | undefined,
    setUrl: (url: string) => void,
    setBusy: (b: boolean) => void
  ) => {
    if (!file) return;
    setError(null);
    setBusy(true);
    try {
      const res = await api.uploadImage(file);
      setUrl(res.image_url);
      triggerHaptic("success");
    } catch (err) {
      triggerHaptic("error");
      setError(err instanceof ApiError ? err.message : "Rasm yuklashda xatolik");
    } finally {
      setBusy(false);
    }
  };

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restaurant || !prodCatId || !prodName.trim()) return;
    setError(null);
    try {
      await api.createProduct({
        restaurant_id: restaurant.id,
        category_id: prodCatId,
        name: prodName.trim(),
        price: Number(prodPrice) || 0,
        description: prodDesc.trim() || undefined,
        image_url: prodImgUrl || undefined,
      });
      setProdName("");
      setProdPrice("");
      setProdDesc("");
      setProdImgUrl(null);
      triggerHaptic("success");
      await loadMenu();
      onDataChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Mahsulot qo'shishda xatolik");
    }
  };

  const startEditProduct = (p: Product) => {
    setEditingProdId(p.id);
    setEditProdCatId(p.category_id);
    setEditProdName(p.name);
    setEditProdPrice(String(p.price));
    setEditProdDesc(p.description ?? "");
    setEditProdImgUrl(p.image_url);
  };

  const handleSaveProductEdit = async (productId: number) => {
    if (!editProdName.trim()) return;
    setError(null);
    try {
      await api.updateProduct(productId, {
        category_id: editProdCatId,
        name: editProdName.trim(),
        price: Number(editProdPrice) || 0,
        description: editProdDesc.trim() || undefined,
        image_url: editProdImgUrl ?? undefined,
      });
      setEditingProdId(null);
      triggerHaptic("success");
      await loadMenu();
      onDataChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Taomni tahrirlashda xatolik");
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
        <h2>Boshqaruv paneli</h2>
      </div>

      <div className="segmented">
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
      </div>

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

          {ordersLoading && orders.length === 0 ? (
            <div className="loading-box">Buyurtmalar yuklanmoqda...</div>
          ) : orders.length === 0 ? (
            <div className="empty-state">
              <p>Hozircha buyurtmalar yo'q.</p>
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
                      <strong>Jami:</strong> {formatPrice(order.total)}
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
          {!restaurant ? (
            <div className="empty-state">
              <UtensilsCrossed size={36} />
              <p>Ma'lumotlar yuklanmoqda...</p>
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
                  <h3>Yangi taom</h3>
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
                    <label className="file-upload-btn">
                      <ImagePlus size={18} />
                      <span>
                        {uploadingImg
                          ? "Rasm yuklanmoqda..."
                          : prodImgUrl
                            ? "Rasm yuklandi (almashtirish)"
                            : "Rasm tanlash (fayl)"}
                      </span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        hidden
                        onChange={(e) =>
                          void handleFileUpload(
                            e.target.files?.[0],
                            setProdImgUrl,
                            setUploadingImg
                          )
                        }
                      />
                    </label>
                    {prodImgUrl && (
                      <img
                        src={resolveMediaUrl(prodImgUrl)!}
                        alt="Preview"
                        className="upload-preview"
                      />
                    )}
                    <button type="submit" className="btn-primary" disabled={uploadingImg}>
                      Taom qo'shish
                    </button>
                  </form>
                </div>
              )}

              {menuCategories.map((cat) => (
                <div key={cat.id} className="card stack-form">
                  {editingCatId === cat.id ? (
                    <div className="admin-courier-row">
                      <input
                        type="text"
                        value={editingCatName}
                        onChange={(e) => setEditingCatName(e.target.value)}
                      />
                      <button
                        type="button"
                        className="icon-btn"
                        onClick={() => void handleSaveCategoryEdit(cat.id)}
                      >
                        <Check size={18} />
                      </button>
                      <button
                        type="button"
                        className="icon-btn danger"
                        onClick={() => setEditingCatId(null)}
                      >
                        <X size={18} />
                      </button>
                    </div>
                  ) : (
                    <div className="page-header-row">
                      <strong>{cat.name}</strong>
                      <div className="address-actions">
                        <button
                          type="button"
                          className="icon-btn"
                          onClick={() => {
                            setEditingCatId(cat.id);
                            setEditingCatName(cat.name);
                          }}
                        >
                          <Pencil size={16} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn danger"
                          onClick={() => void handleDeleteCategory(cat.id)}
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </div>
                  )}

                  {cat.products.length === 0 ? (
                    <div className="muted">Taomlar yo'q</div>
                  ) : (
                    cat.products.map((p) =>
                      editingProdId === p.id ? (
                        <div key={p.id} className="address-row stack-form" style={{ alignItems: "stretch" }}>
                          <select
                            value={editProdCatId}
                            onChange={(e) => setEditProdCatId(Number(e.target.value))}
                          >
                            {menuCategories.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name}
                              </option>
                            ))}
                          </select>
                          <input
                            type="text"
                            value={editProdName}
                            onChange={(e) => setEditProdName(e.target.value)}
                            placeholder="Taom nomi"
                          />
                          <input
                            type="number"
                            min={0}
                            value={editProdPrice}
                            onChange={(e) => setEditProdPrice(e.target.value)}
                            placeholder="Narxi"
                          />
                          <input
                            type="text"
                            value={editProdDesc}
                            onChange={(e) => setEditProdDesc(e.target.value)}
                            placeholder="Tavsif"
                          />
                          <label className="file-upload-btn">
                            <ImagePlus size={16} />
                            <span>
                              {editUploadingImg ? "Yuklanmoqda..." : "Yangi rasm yuklash"}
                            </span>
                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/webp"
                              hidden
                              onChange={(e) =>
                                void handleFileUpload(
                                  e.target.files?.[0],
                                  (u) => setEditProdImgUrl(u),
                                  setEditUploadingImg
                                )
                              }
                            />
                          </label>
                          <div className="admin-actions-row">
                            <button
                              type="button"
                              className="btn-primary"
                              style={{ flex: 1, padding: "8px" }}
                              disabled={editUploadingImg}
                              onClick={() => void handleSaveProductEdit(p.id)}
                            >
                              Saqlash
                            </button>
                            <button
                              type="button"
                              className="btn-secondary"
                              style={{ flex: 1, padding: "8px" }}
                              onClick={() => setEditingProdId(null)}
                            >
                              Bekor qilish
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div key={p.id} className="address-row">
                          <div className="admin-prod-left">
                            {resolveMediaUrl(p.image_url) && (
                              <img
                                src={resolveMediaUrl(p.image_url)!}
                                alt={p.name}
                                className="admin-prod-thumb"
                              />
                            )}
                            <div>
                              <div style={{ fontWeight: 600, fontSize: 14 }}>{p.name}</div>
                              <div className="muted">{formatPrice(p.price)}</div>
                            </div>
                          </div>
                          <div className="address-actions">
                            <button
                              type="button"
                              className="btn-secondary"
                              style={{ padding: "5px 9px", fontSize: 12 }}
                              onClick={() => void handleToggleProduct(p.id, p.is_available)}
                            >
                              {p.is_available ? "Sotuvda" : "Tugagan"}
                            </button>
                            <button
                              type="button"
                              className="icon-btn"
                              onClick={() => startEditProduct(p)}
                            >
                              <Pencil size={15} />
                            </button>
                            <button
                              type="button"
                              className="icon-btn danger"
                              onClick={() => void handleDeleteProduct(p.id)}
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </div>
                      )
                    )
                  )}
                </div>
              ))}
            </>
          )}
        </div>
      )}
    </div>
  );
}
