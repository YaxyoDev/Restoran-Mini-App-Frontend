import { useCallback, useEffect, useState } from "react";
import { ClipboardList, Shield, User as UserIcon, UtensilsCrossed } from "lucide-react";
import { api, ApiError, getStoredToken, setStoredToken } from "./api";
import { AdminView } from "./components/AdminView";
import { CartModal } from "./components/CartModal";
import { MenuView } from "./components/MenuView";
import { OrdersView } from "./components/OrdersView";
import { ProfileView } from "./components/ProfileView";
import { getInitData, initTelegramApp, triggerHaptic } from "./telegram";
import type { Address, CartItem, MenuCategory, Order, Product, Restaurant, User } from "./types";

type Tab = "menu" | "orders" | "profile" | "admin";

export function App() {
  const [tab, setTab] = useState<Tab>("menu");
  const [user, setUser] = useState<User | null>(null);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [authError, setAuthError] = useState<string | null>(null);

  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [menuLoading, setMenuLoading] = useState(true);

  const [cart, setCart] = useState<Record<number, CartItem>>({});
  const [cartOpen, setCartOpen] = useState(false);
  const [lastCreatedOrderId, setLastCreatedOrderId] = useState<number | null>(null);

  const loadAddresses = useCallback(async () => {
    try {
      const list = await api.getAddresses();
      setAddresses(list);
    } catch {
      setAddresses([]);
    }
  }, []);

  const bootstrapAuth = useCallback(async () => {
    setAuthError(null);
    const initData = getInitData();
    try {
      if (initData) {
        const res = await api.authTelegram(initData);
        setStoredToken(res.access_token);
        setUser(res.user);
        await loadAddresses();
        return;
      }
      if (getStoredToken()) {
        const me = await api.getMe();
        setUser(me);
        await loadAddresses();
      }
    } catch (err) {
      setAuthError(err instanceof ApiError ? err.message : "Avtorizatsiya xatosi");
    }
  }, [loadAddresses]);

  const loadRestaurantAndMenu = useCallback(async () => {
    setMenuLoading(true);
    try {
      const list = await api.getRestaurants();
      const single = list[0] ?? null;
      setRestaurant(single);
      if (single) {
        const full = await api.getRestaurantMenu(single.id);
        setCategories(full);
      } else {
        setCategories([]);
      }
    } catch {
      setRestaurant(null);
      setCategories([]);
    } finally {
      setMenuLoading(false);
    }
  }, []);

  useEffect(() => {
    initTelegramApp();
    void bootstrapAuth();
    void loadRestaurantAndMenu();
  }, [bootstrapAuth, loadRestaurantAndMenu]);

  const handleAddToCart = (product: Product) => {
    triggerHaptic("light");
    setCart((prev) => {
      const existing = prev[product.id];
      const nextQty = Math.min((existing?.quantity ?? 0) + 1, 50);
      return { ...prev, [product.id]: { product, quantity: nextQty } };
    });
  };

  const handleRemoveFromCart = (productId: number) => {
    triggerHaptic("light");
    setCart((prev) => {
      const existing = prev[productId];
      if (!existing) return prev;
      if (existing.quantity <= 1) {
        const next = { ...prev };
        delete next[productId];
        return next;
      }
      return { ...prev, [productId]: { ...existing, quantity: existing.quantity - 1 } };
    });
  };

  const handleOrderCreated = (order: Order) => {
    setCartOpen(false);
    setLastCreatedOrderId(order.id);
    setTab("orders");
  };

  const handleDevAuth = async (value: string, mode: "initData" | "jwt") => {
    setAuthError(null);
    if (!value) return;
    try {
      if (mode === "initData") {
        const res = await api.authTelegram(value);
        setStoredToken(res.access_token);
        setUser(res.user);
      } else {
        setStoredToken(value);
        const me = await api.getMe();
        setUser(me);
      }
      await loadAddresses();
    } catch (err) {
      setAuthError(err instanceof ApiError ? err.message : "Kirishda xatolik");
    }
  };

  return (
    <div className="app-shell">
      {authError && <div className="top-alert">{authError}</div>}

      <main className="app-main">
        {tab === "menu" && (
          <MenuView
            restaurant={restaurant}
            categories={categories}
            loading={menuLoading}
            cart={cart}
            onAddToCart={handleAddToCart}
            onRemoveFromCart={handleRemoveFromCart}
            onOpenCart={() => setCartOpen(true)}
          />
        )}

        {tab === "orders" && (
          <OrdersView
            isAuthenticated={Boolean(user)}
            initialSelectedOrderId={lastCreatedOrderId}
          />
        )}

        {tab === "profile" && (
          <ProfileView
            user={user}
            addresses={addresses}
            onUserUpdated={setUser}
            onAddressesChanged={() => void loadAddresses()}
            onDevAuth={handleDevAuth}
          />
        )}

        {tab === "admin" && user?.role === "ADMIN" && (
          <AdminView
            restaurant={restaurant}
            onDataChanged={() => void loadRestaurantAndMenu()}
          />
        )}
      </main>

      <CartModal
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        restaurant={restaurant}
        cart={cart}
        onAdd={handleAddToCart}
        onRemove={handleRemoveFromCart}
        onClearCart={() => setCart({})}
        user={user}
        addresses={addresses}
        onOrderCreated={handleOrderCreated}
      />

      <nav className={`bottom-nav ${user?.role === "ADMIN" ? "bottom-nav-4" : ""}`}>
        <button
          type="button"
          className={tab === "menu" ? "active" : ""}
          onClick={() => setTab("menu")}
        >
          <UtensilsCrossed size={20} />
          <span>Menyu</span>
        </button>
        <button
          type="button"
          className={tab === "orders" ? "active" : ""}
          onClick={() => setTab("orders")}
        >
          <ClipboardList size={20} />
          <span>Buyurtmalar</span>
        </button>
        <button
          type="button"
          className={tab === "profile" ? "active" : ""}
          onClick={() => setTab("profile")}
        >
          <UserIcon size={20} />
          <span>Profil</span>
        </button>
        {user?.role === "ADMIN" && (
          <button
            type="button"
            className={tab === "admin" ? "active" : ""}
            onClick={() => setTab("admin")}
          >
            <Shield size={20} />
            <span>Admin</span>
          </button>
        )}
      </nav>
    </div>
  );
}

export default App;
