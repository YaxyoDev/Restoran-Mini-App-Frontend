import { useCallback, useEffect, useState } from "react";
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
      setError(err instanceof ApiError ? err.message : "Statusni o'zgartirib bo'lmadi");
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
      triggerHaptic("light");
      await loadMenu();
      onDataChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Holatni o'zgartirishda xatolik");
    }
  };

  const handleDeleteProduct = async (productId: number) => {
    try {
      await api.deleteProduct(productId);
      triggerHaptic("light");
      await loadMenu();
      onDataChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Mahsulotni o'chirishda xatolik");
    }
  };

  return (
    <div className="flex flex-col gap-4 animate-fade-up">
      <header className="pt-2 flex items-center gap-2">
        <h1 className="font-headline text-[20px] font-bold text-light-on-surface dark:text-dark-on-surface">
          Boshqaruv paneli
        </h1>
        <span className="rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary px-2 py-0.5 text-[10.5px] font-bold">
          ADMIN
        </span>
      </header>

      {/* 2-Tab Segmented Control */}
      <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-light-surface-container dark:bg-dark-surface-container">
        <button
          type="button"
          onClick={() => setSection("orders")}
          className={`btn-press rounded-xl px-3 py-2 text-[13.5px] font-semibold ${
            section === "orders"
              ? "bg-light-surface-container-lowest dark:bg-dark-surface-container-highest text-light-on-surface dark:text-dark-on-surface shadow-sm"
              : "text-light-on-surface-variant dark:text-dark-on-surface-variant"
          }`}
        >
          Buyurtmalar
        </button>
        <button
          type="button"
          onClick={() => setSection("menu")}
          className={`btn-press rounded-xl px-3 py-2 text-[13.5px] font-semibold ${
            section === "menu"
              ? "bg-light-surface-container-lowest dark:bg-dark-surface-container-highest text-light-on-surface dark:text-dark-on-surface shadow-sm"
              : "text-light-on-surface-variant dark:text-dark-on-surface-variant"
          }`}
        >
          Menyu
        </button>
      </div>

      {error && (
        <div className="rounded-xl bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container px-3 py-2.5 text-[13px] font-medium">
          {error}
        </div>
      )}
      {infoMsg && (
        <div className="rounded-xl bg-success-container text-on-success-container px-3 py-2.5 text-[13px] font-medium">
          {infoMsg}
        </div>
      )}

      {section === "orders" && (
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as OrderStatus | "ALL")}
              className="flex-1 rounded-2xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2.5 text-[13.5px] text-light-on-surface dark:text-dark-on-surface"
            >
              <option value="ALL">Barcha holatlar</option>
              <option value="NEW">Yangi (NEW)</option>
              <option value="ACCEPTED">Qabul qilingan</option>
              <option value="PREPARING">Tayyorlanmoqda</option>
              <option value="ON_THE_WAY">Yo'lda</option>
              <option value="DELIVERED">Yetkazildi</option>
              <option value="CANCELLED">Bekor qilingan</option>
            </select>
            <button
              type="button"
              onClick={() => void loadStaffOrders()}
              className="btn-press w-10 h-10 rounded-2xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-center text-light-on-surface dark:text-dark-on-surface"
            >
              <span
                className={`material-symbols-outlined text-[20px] ${
                  ordersLoading ? "animate-spin" : ""
                }`}
              >
                refresh
              </span>
            </button>
          </div>

          {ordersLoading && orders.length === 0 ? (
            <div className="py-12 text-center text-[14px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Buyurtmalar yuklanmoqda...
            </div>
          ) : orders.length === 0 ? (
            <div className="py-12 text-center text-[14px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Hozircha buyurtmalar yo'q.
            </div>
          ) : (
            orders.map((order) => {
              const meta = ORDER_STATUS_META[order.status];
              const actions = NEXT_STATUS_ACTIONS[order.status] ?? [];
              return (
                <article
                  key={order.id}
                  className="rounded-2xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant/60 dark:border-dark-outline-variant/50 shadow-sm p-4 flex flex-col gap-3"
                >
                  <header className="flex items-center justify-between gap-2">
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
                    <span className="font-title text-[15px] font-bold tabular-nums text-light-on-surface dark:text-dark-on-surface">
                      {formatPrice(order.total)}
                    </span>
                  </header>

                  <div className="text-[11.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant -mt-1.5">
                    {formatDateTime(order.created_at)}
                  </div>

                  <div className="rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container p-2.5 flex flex-col gap-1 text-[12.5px]">
                    <p className="font-semibold text-light-on-surface dark:text-dark-on-surface">
                      {order.phone}
                    </p>
                    <p className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {order.address_text}
                    </p>
                    <p className="text-light-on-surface dark:text-dark-on-surface pt-1">
                      {order.items.map((i) => `${i.quantity}x ${i.product_name}`).join(", ")}
                    </p>
                    {order.comment && (
                      <p className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        Izoh: {order.comment}
                      </p>
                    )}
                    {order.courier_id && (
                      <p className="text-light-primary dark:text-dark-primary font-semibold">
                        Kuryer ID: #{order.courier_id}
                      </p>
                    )}
                  </div>

                  {order.status !== "DELIVERED" && order.status !== "CANCELLED" && (
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        placeholder="Kuryer ID"
                        value={courierInputs[order.id] ?? ""}
                        onChange={(e) =>
                          setCourierInputs((p) => ({ ...p, [order.id]: e.target.value }))
                        }
                        className="flex-1 rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-1.5 font-mono text-[13px] text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline dark:placeholder:text-dark-outline"
                      />
                      <button
                        type="button"
                        onClick={() => void handleAssignCourier(order.id)}
                        className="btn-press rounded-xl bg-light-surface-container dark:bg-dark-surface-container text-light-primary dark:text-dark-primary px-3 py-1.5 text-[12px] font-semibold"
                      >
                        Biriktirish
                      </button>
                    </div>
                  )}

                  {actions.length > 0 && (
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      {actions.map((act) => (
                        <button
                          key={act.next}
                          type="button"
                          onClick={() => void handleOrderStatus(order.id, act.next)}
                          className={`btn-press rounded-xl px-3 py-2 text-[12.5px] font-semibold ${
                            act.next === "CANCELLED"
                              ? "bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container"
                              : "bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary"
                          }`}
                        >
                          {act.label}
                        </button>
                      ))}
                    </div>
                  )}
                </article>
              );
            })
          )}
        </div>
      )}

      {section === "menu" && (
        <div className="flex flex-col gap-4">
          {!restaurant ? (
            <div className="py-12 text-center text-[14px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Yuklanmoqda...
            </div>
          ) : (
            <>
              {/* Categories Card */}
              <section className="rounded-2xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant/60 dark:border-dark-outline-variant/50 shadow-sm p-4 flex flex-col gap-3">
                <h2 className="font-title text-[16px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Kategoriyalar
                </h2>
                <form onSubmit={handleCreateCategory} className="flex items-center gap-2">
                  <input
                    type="text"
                    placeholder="Yangi kategoriya nomi..."
                    value={catName}
                    onChange={(e) => setCatName(e.target.value)}
                    required
                    className="flex-1 rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 text-[13px] text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline dark:placeholder:text-dark-outline"
                  />
                  <button
                    type="submit"
                    className="btn-press rounded-xl bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary px-3.5 py-2 text-[12.5px] font-semibold shrink-0"
                  >
                    Qo'shish
                  </button>
                </form>

                <div className="flex flex-col gap-2">
                  {menuCategories.map((cat) => (
                    <div
                      key={cat.id}
                      className="rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container px-3 py-2.5 flex items-center justify-between gap-2"
                    >
                      {editingCatId === cat.id ? (
                        <div className="flex-1 flex items-center gap-2">
                          <input
                            type="text"
                            value={editingCatName}
                            onChange={(e) => setEditingCatName(e.target.value)}
                            className="flex-1 rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant px-2.5 py-1 text-[13px] text-light-on-surface dark:text-dark-on-surface"
                          />
                          <button
                            type="button"
                            onClick={() => void handleSaveCategoryEdit(cat.id)}
                            className="btn-press p-1 text-success"
                          >
                            <span className="material-symbols-outlined text-[18px]">check</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingCatId(null)}
                            className="btn-press p-1 text-light-error dark:text-dark-error"
                          >
                            <span className="material-symbols-outlined text-[18px]">close</span>
                          </button>
                        </div>
                      ) : (
                        <>
                          <span className="text-[13px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                            {cat.name} ({cat.products.length})
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              aria-label="Tahrirlash"
                              onClick={() => {
                                setEditingCatId(cat.id);
                                setEditingCatName(cat.name);
                              }}
                              className="btn-press p-1.5 text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary"
                            >
                              <span className="material-symbols-outlined text-[18px]">edit</span>
                            </button>
                            <button
                              type="button"
                              aria-label="O'chirish"
                              onClick={() => void handleDeleteCategory(cat.id)}
                              className="btn-press p-1.5 text-light-outline dark:text-dark-outline hover:text-light-error"
                            >
                              <span className="material-symbols-outlined text-[18px]">delete</span>
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              </section>

              {/* Add Product Form */}
              {menuCategories.length > 0 && (
                <section className="rounded-2xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant/60 dark:border-dark-outline-variant/50 shadow-sm p-4 flex flex-col gap-3">
                  <h2 className="font-title text-[16px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                    Yangi taom qo'shish
                  </h2>
                  <form onSubmit={handleCreateProduct} className="flex flex-col gap-2.5">
                    <select
                      value={prodCatId}
                      onChange={(e) => setProdCatId(Number(e.target.value))}
                      className="w-full rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 text-[13.5px] text-light-on-surface dark:text-dark-on-surface"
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
                      className="w-full rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 text-[13.5px] text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline dark:placeholder:text-dark-outline"
                    />
                    <input
                      type="number"
                      min={0}
                      placeholder="Narxi (so'm)"
                      value={prodPrice}
                      onChange={(e) => setProdPrice(e.target.value)}
                      required
                      className="w-full rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 text-[13.5px] tabular-nums text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline dark:placeholder:text-dark-outline"
                    />
                    <textarea
                      rows={2}
                      placeholder="Qisqa tavsif (ixtiyoriy)..."
                      value={prodDesc}
                      onChange={(e) => setProdDesc(e.target.value)}
                      className="w-full rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 text-[13.5px] text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline dark:placeholder:text-dark-outline"
                    />

                    <label className="btn-press rounded-2xl border-2 border-dashed border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low/50 dark:bg-dark-surface-container/50 p-3 flex items-center gap-3 cursor-pointer">
                      {prodImgUrl ? (
                        <img
                          src={resolveMediaUrl(prodImgUrl)!}
                          alt="Preview"
                          className="w-12 h-12 rounded-xl object-cover shrink-0"
                        />
                      ) : (
                        <div className="w-12 h-12 rounded-xl bg-light-surface-container dark:bg-dark-surface-container flex items-center justify-center text-light-primary dark:text-dark-primary shrink-0">
                          <span className="material-symbols-outlined text-[22px]">
                            add_photo_alternate
                          </span>
                        </div>
                      )}
                      <div>
                        <p className="text-[12.5px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                          {uploadingImg
                            ? "Rasm yuklanmoqda..."
                            : prodImgUrl
                              ? "Rasm yuklandi (almashtirish)"
                              : "Taom rasmini yuklash (fayl)"}
                        </p>
                        <p className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          JPG, PNG yoki WEBP (max. 5 MB)
                        </p>
                      </div>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="sr-only"
                        onChange={(e) =>
                          void handleFileUpload(
                            e.target.files?.[0],
                            setProdImgUrl,
                            setUploadingImg
                          )
                        }
                      />
                    </label>

                    <button
                      type="submit"
                      disabled={uploadingImg}
                      className="btn-press w-full rounded-xl bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary px-4 py-2.5 font-semibold text-[14px] disabled:opacity-50"
                    >
                      Taomni saqlash
                    </button>
                  </form>
                </section>
              )}

              {/* Product List by Category */}
              {menuCategories.map((cat) => (
                <section
                  key={cat.id}
                  className="rounded-2xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant/60 dark:border-dark-outline-variant/50 shadow-sm p-4 flex flex-col gap-2.5"
                >
                  <h3 className="font-title text-[15px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                    {cat.name}
                  </h3>
                  {cat.products.length === 0 ? (
                    <p className="text-[12.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Taomlar yo'q
                    </p>
                  ) : (
                    cat.products.map((p) =>
                      editingProdId === p.id ? (
                        <div
                          key={p.id}
                          className="animate-fade-in rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container p-3 flex flex-col gap-2"
                        >
                          <select
                            value={editProdCatId}
                            onChange={(e) => setEditProdCatId(Number(e.target.value))}
                            className="w-full rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant px-2.5 py-2 text-[13px] text-light-on-surface dark:text-dark-on-surface"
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
                            className="w-full rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant px-2.5 py-2 text-[13px] text-light-on-surface dark:text-dark-on-surface"
                          />
                          <input
                            type="number"
                            min={0}
                            value={editProdPrice}
                            onChange={(e) => setEditProdPrice(e.target.value)}
                            placeholder="Narxi"
                            className="w-full rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant px-2.5 py-2 text-[13px] text-light-on-surface dark:text-dark-on-surface"
                          />
                          <input
                            type="text"
                            value={editProdDesc}
                            onChange={(e) => setEditProdDesc(e.target.value)}
                            placeholder="Tavsif"
                            className="w-full rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant px-2.5 py-2 text-[13px] text-light-on-surface dark:text-dark-on-surface"
                          />
                          <label className="btn-press rounded-xl border border-dashed border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 flex items-center gap-2 text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface cursor-pointer">
                            <span className="material-symbols-outlined text-[18px]">
                              add_photo_alternate
                            </span>
                            <span>
                              {editUploadingImg ? "Yuklanmoqda..." : "Yangi rasm yuklash"}
                            </span>
                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/webp"
                              className="sr-only"
                              onChange={(e) =>
                                void handleFileUpload(
                                  e.target.files?.[0],
                                  (u) => setEditProdImgUrl(u),
                                  setEditUploadingImg
                                )
                              }
                            />
                          </label>
                          <div className="grid grid-cols-2 gap-2 pt-1">
                            <button
                              type="button"
                              disabled={editUploadingImg}
                              onClick={() => void handleSaveProductEdit(p.id)}
                              className="btn-press rounded-xl bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary py-2 text-[12.5px] font-semibold"
                            >
                              Saqlash
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingProdId(null)}
                              className="btn-press rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface py-2 text-[12.5px] font-semibold"
                            >
                              Bekor qilish
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div
                          key={p.id}
                          className="rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container p-2.5 flex items-center justify-between gap-2"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            {resolveMediaUrl(p.image_url) ? (
                              <img
                                src={resolveMediaUrl(p.image_url)!}
                                alt={p.name}
                                className="w-11 h-11 rounded-lg object-cover shrink-0"
                              />
                            ) : (
                              <div className="w-11 h-11 rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-high flex items-center justify-center text-light-outline shrink-0">
                                <span className="material-symbols-outlined text-[18px]">
                                  lunch_dining
                                </span>
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="text-[13.5px] font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
                                {p.name}
                              </p>
                              <p className="text-[12px] tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">
                                {formatPrice(p.price)}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => void handleToggleProduct(p.id, p.is_available)}
                              className={`btn-press rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                                p.is_available
                                  ? "bg-success-container text-on-success-container"
                                  : "bg-light-error-container text-light-on-error-container"
                              }`}
                            >
                              {p.is_available ? "Sotuvda" : "Tugagan"}
                            </button>
                            <button
                              type="button"
                              aria-label="Tahrirlash"
                              onClick={() => startEditProduct(p)}
                              className="btn-press p-1.5 text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary"
                            >
                              <span className="material-symbols-outlined text-[18px]">edit</span>
                            </button>
                            <button
                              type="button"
                              aria-label="O'chirish"
                              onClick={() => void handleDeleteProduct(p.id)}
                              className="btn-press p-1.5 text-light-outline dark:text-dark-outline hover:text-light-error"
                            >
                              <span className="material-symbols-outlined text-[18px]">delete</span>
                            </button>
                          </div>
                        </div>
                      )
                    )
                  )}
                </section>
              ))}
            </>
          )}
        </div>
      )}
    </div>
  );
}
