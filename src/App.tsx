import { useCallback, useEffect, useState } from "react";
import { api, ApiError, getStoredToken, setStoredToken } from "./api";
import { AdminView } from "./components/AdminView";
import { CartModal } from "./components/CartModal";
import { MenuView } from "./components/MenuView";
import { OrdersView } from "./components/OrdersView";
import { ProfileView } from "./components/ProfileView";
import {
  getCurrentTheme,
  getInitData,
  initTelegramApp,
  toggleAppTheme,
  triggerHaptic,
} from "./telegram";
import type { Address, CartItem, MenuCategory, Order, Product, Restaurant, User } from "./types";

type Tab = "menu" | "orders" | "profile" | "admin";

export function App() {
  const [tab, setTab] = useState<Tab>("menu");
  const [theme, setTheme] = useState<"light" | "dark">("light");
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
    setTheme(getCurrentTheme());
    void bootstrapAuth();
    void loadRestaurantAndMenu();
  }, [bootstrapAuth, loadRestaurantAndMenu]);

  const handleToggleTheme = () => {
    setTheme(toggleAppTheme());
  };

  const handleSwitchTab = (next: Tab) => {
    triggerHaptic("light");
    setTab(next);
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
    <div className="min-h-screen w-full max-w-[430px] mx-auto bg-light-background dark:bg-dark-background text-light-on-background dark:text-dark-on-background flex flex-col pb-28 relative">
      {authError && (
        <div className="bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container px-4 py-2.5 text-[13px] font-medium text-center">
          {authError}
        </div>
      )}

      <main className="px-4 pt-2 pb-6 flex-1">
        {tab === "menu" && (
          <MenuView
            restaurant={restaurant}
            categories={categories}
            loading={menuLoading}
            cart={cart}
            onAddToCart={handleAddToCart}
            onRemoveFromCart={handleRemoveFromCart}
            onOpenCart={() => setCartOpen(true)}
            theme={theme}
            onToggleTheme={handleToggleTheme}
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

      {/* Bottom Navigation */}
      <nav className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[430px] bg-light-surface-container-lowest/95 dark:bg-dark-surface-container-low/95 backdrop-blur-md border-t border-light-outline-variant/60 dark:border-dark-outline-variant/50 z-40">
        <div className={`grid h-16 ${user?.role === "ADMIN" ? "grid-cols-4" : "grid-cols-3"}`}>
          <button
            type="button"
            onClick={() => handleSwitchTab("menu")}
            className={`btn-press flex flex-col items-center justify-center gap-0.5 ${
              tab === "menu"
                ? "text-light-primary dark:text-dark-primary"
                : "text-light-on-surface-variant dark:text-dark-on-surface-variant"
            }`}
          >
            <span className="material-symbols-outlined text-[22px]">restaurant</span>
            <span className="text-[11px] font-semibold">Menyu</span>
          </button>

          <button
            type="button"
            onClick={() => handleSwitchTab("orders")}
            className={`btn-press flex flex-col items-center justify-center gap-0.5 ${
              tab === "orders"
                ? "text-light-primary dark:text-dark-primary"
                : "text-light-on-surface-variant dark:text-dark-on-surface-variant"
            }`}
          >
            <span className="material-symbols-outlined text-[22px]">receipt_long</span>
            <span className="text-[11px] font-semibold">Buyurtmalar</span>
          </button>

          <button
            type="button"
            onClick={() => handleSwitchTab("profile")}
            className={`btn-press flex flex-col items-center justify-center gap-0.5 ${
              tab === "profile"
                ? "text-light-primary dark:text-dark-primary"
                : "text-light-on-surface-variant dark:text-dark-on-surface-variant"
            }`}
          >
            <span className="material-symbols-outlined text-[22px]">person</span>
            <span className="text-[11px] font-semibold">Profil</span>
          </button>

          {user?.role === "ADMIN" && (
            <button
              type="button"
              onClick={() => handleSwitchTab("admin")}
              className={`btn-press flex flex-col items-center justify-center gap-0.5 ${
                tab === "admin"
                  ? "text-light-primary dark:text-dark-primary"
                  : "text-light-on-surface-variant dark:text-dark-on-surface-variant"
              }`}
            >
              <span className="material-symbols-outlined text-[22px]">admin_panel_settings</span>
              <span className="text-[11px] font-semibold">Admin</span>
            </button>
          )}
        </div>
      </nav>
    </div>
  );
}

export default App;
