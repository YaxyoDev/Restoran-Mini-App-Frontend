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

  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [selectedRestaurant, setSelectedRestaurant] = useState<Restaurant | null>(null);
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

  const loadMenuForRestaurant = useCallback(async (restaurant: Restaurant) => {
    setMenuLoading(true);
    try {
      const full = await api.getRestaurantMenu(restaurant.id);
      setCategories(full);
    } finally {
      setMenuLoading(false);
    }
  }, []);

  const refreshRestaurants = useCallback(async () => {
    setMenuLoading(true);
    try {
      const list = await api.getRestaurants();
      setRestaurants(list);
      if (list.length > 0) {
        const target =
          (selectedRestaurant && list.find((r) => r.id === selectedRestaurant.id)) || list[0];
        setSelectedRestaurant(target);
        await loadMenuForRestaurant(target);
      } else {
        setMenuLoading(false);
      }
    } catch {
      setMenuLoading(false);
    }
  }, [loadMenuForRestaurant, selectedRestaurant]);

  useEffect(() => {
    initTelegramApp();
    void bootstrapAuth();
    void refreshRestaurants();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSelectRestaurant = (restaurant: Restaurant) => {
    if (selectedRestaurant?.id === restaurant.id) return;
    setSelectedRestaurant(restaurant);
    setCart({});
    void loadMenuForRestaurant(restaurant);
  };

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
            restaurants={restaurants}
            selectedRestaurant={selectedRestaurant}
            onSelectRestaurant={handleSelectRestaurant}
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
            restaurants={restaurants}
            onDataChanged={() => void refreshRestaurants()}
          />
        )}
      </main>

      <CartModal
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        restaurant={selectedRestaurant}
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
