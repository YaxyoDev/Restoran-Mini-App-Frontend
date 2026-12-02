import { useMemo, useState } from "react";
import { resolveMediaUrl } from "../api";
import type { CartItem, MenuCategory, Product, Restaurant } from "../types";
import { formatPrice } from "../utils/format";

interface MenuViewProps {
  restaurant: Restaurant | null;
  categories: MenuCategory[];
  loading: boolean;
  cart: Record<number, CartItem>;
  onAddToCart: (product: Product) => void;
  onRemoveFromCart: (productId: number) => void;
  onOpenCart: () => void;
  theme: "light" | "dark";
  onToggleTheme: () => void;
}

export function MenuView({
  restaurant,
  categories,
  loading,
  cart,
  onAddToCart,
  onRemoveFromCart,
  onOpenCart,
  theme,
  onToggleTheme,
}: MenuViewProps) {
  const [activeCategoryId, setActiveCategoryId] = useState<number | "all">("all");
  const [search, setSearch] = useState("");

  const cartSummary = useMemo(() => {
    let count = 0;
    let subtotal = 0;
    for (const item of Object.values(cart)) {
      count += item.quantity;
      subtotal += item.product.price * item.quantity;
    }
    return { count, subtotal };
  }, [cart]);

  const filteredCategories = useMemo(() => {
    const q = search.trim().toLowerCase();
    return categories
      .filter((c) => activeCategoryId === "all" || c.id === activeCategoryId)
      .map((c) => ({
        ...c,
        products: q
          ? c.products.filter(
              (p) =>
                p.name.toLowerCase().includes(q) ||
                (p.description ?? "").toLowerCase().includes(q)
            )
          : c.products,
      }))
      .filter((c) => c.products.length > 0);
  }, [categories, activeCategoryId, search]);

  return (
    <div className="flex flex-col gap-4 animate-fade-up">
      {/* Top App Header */}
      <header className="pt-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary flex items-center justify-center shadow-sm">
            <span className="material-symbols-outlined text-[20px]">restaurant</span>
          </div>
          <div>
            <h1 className="font-headline text-[18px] font-bold text-light-on-surface dark:text-dark-on-surface leading-tight">
              {restaurant?.name || "Restoran"}
            </h1>
            <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Issiq taomlar • Tez yetkazib berish
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label="Yorug' va tungi rejimni almashtirish"
          className="btn-press inline-flex items-center justify-center w-9 h-9 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant"
        >
          <span className="material-symbols-outlined text-[18px]">
            {theme === "dark" ? "light_mode" : "dark_mode"}
          </span>
        </button>
      </header>

      {/* Restaurant Hero Banner Card */}
      {restaurant && (
        <section className="rounded-2xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant/60 dark:border-dark-outline-variant/50 shadow-sm overflow-hidden">
          <div className="relative h-32 w-full bg-gradient-to-br from-brand-coral via-light-primary to-[#742408] flex items-end p-3.5">
            {restaurant.logo_url && (
              <img
                src={resolveMediaUrl(restaurant.logo_url) ?? undefined}
                alt={restaurant.name}
                className="absolute inset-0 w-full h-full object-cover"
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />
            <div className="absolute top-3 left-3">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 shadow-sm text-[11px] font-semibold ${
                  restaurant.is_active
                    ? "bg-success-container text-on-success-container"
                    : "bg-light-error-container text-light-on-error-container"
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    restaurant.is_active ? "bg-success animate-pulse" : "bg-light-error"
                  }`}
                />
                <span>{restaurant.is_active ? "Ochiq" : "Yopiq"}</span>
              </span>
            </div>
            <h2 className="relative z-10 font-headline text-[20px] font-bold text-white leading-tight">
              {restaurant.name}
            </h2>
          </div>

          <div className="p-3.5 flex flex-col gap-3">
            {restaurant.description && (
              <p className="text-[12.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {restaurant.description}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface px-2.5 py-1 text-[11px] font-semibold">
                <span className="material-symbols-outlined text-[14px] text-light-primary dark:text-dark-primary">
                  schedule
                </span>
                <span>
                  {restaurant.open_time && restaurant.close_time
                    ? `${restaurant.open_time.slice(0, 5)}–${restaurant.close_time.slice(0, 5)}`
                    : "24/7"}
                </span>
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface px-2.5 py-1 text-[11px] font-semibold">
                <span className="material-symbols-outlined text-[14px] text-light-primary dark:text-dark-primary">
                  delivery_dining
                </span>
                <span>
                  {restaurant.delivery_fee > 0 ? formatPrice(restaurant.delivery_fee) : "Bepul"}
                </span>
              </span>
              {restaurant.min_order_amount > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface px-2.5 py-1 text-[11px] font-semibold">
                  <span className="material-symbols-outlined text-[14px] text-light-primary dark:text-dark-primary">
                    shopping_bag
                  </span>
                  <span>Min. {formatPrice(restaurant.min_order_amount)}</span>
                </span>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Search Bar */}
      <label className="relative flex items-center w-full">
        <span className="material-symbols-outlined text-[20px] text-light-outline dark:text-dark-outline absolute left-3.5 pointer-events-none">
          search
        </span>
        <input
          type="search"
          placeholder="Taom yoki ichimlik qidirish..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full rounded-2xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant pl-10 pr-4 py-2.5 text-[14px] text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline dark:placeholder:text-dark-outline focus:outline-none focus:border-light-primary dark:focus:border-dark-primary transition-colors"
        />
      </label>

      {/* Horizontal Scrollable Category Filter Pills */}
      {categories.length > 0 && (
        <section className="-mx-4 px-4 overflow-x-auto no-scrollbar">
          <div className="flex items-center gap-2 pb-1">
            <button
              type="button"
              onClick={() => setActiveCategoryId("all")}
              className={`btn-press shrink-0 inline-flex items-center justify-center rounded-full px-4 py-2 text-[12px] font-semibold ${
                activeCategoryId === "all"
                  ? "bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary shadow-sm"
                  : "bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-on-surface-variant dark:text-dark-on-surface-variant border border-light-outline-variant dark:border-dark-outline-variant"
              }`}
            >
              Barchasi
            </button>
            {categories.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setActiveCategoryId(c.id)}
                className={`btn-press shrink-0 inline-flex items-center justify-center rounded-full px-4 py-2 text-[12px] font-semibold ${
                  activeCategoryId === c.id
                    ? "bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary shadow-sm"
                    : "bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-on-surface-variant dark:text-dark-on-surface-variant border border-light-outline-variant dark:border-dark-outline-variant"
                }`}
              >
                {c.name}
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Product Grid */}
      {loading ? (
        <div className="py-14 text-center text-light-on-surface-variant dark:text-dark-on-surface-variant text-[14px]">
          Menyu yuklanmoqda...
        </div>
      ) : filteredCategories.length === 0 ? (
        <div className="py-14 flex flex-col items-center gap-2 text-light-on-surface-variant dark:text-dark-on-surface-variant">
          <span className="material-symbols-outlined text-[40px] opacity-60">restaurant_menu</span>
          <p className="text-[14px]">Hozircha taomlar topilmadi.</p>
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          {filteredCategories.map((cat) => (
            <section key={cat.id} className="flex flex-col gap-2.5">
              <h3 className="font-headline text-[16px] font-bold text-light-on-surface dark:text-dark-on-surface">
                {cat.name}
              </h3>
              <div className="grid grid-cols-2 gap-3 items-stretch">
                {cat.products.map((product) => {
                  const qty = cart[product.id]?.quantity ?? 0;
                  const imgUrl = resolveMediaUrl(product.image_url);
                  return (
                    <article
                      key={product.id}
                      className="h-full rounded-2xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant/60 dark:border-dark-outline-variant/50 shadow-sm overflow-hidden flex flex-col justify-between transition-transform duration-150"
                    >
                      <div>
                        <div className="p-2 pb-0">
                          {imgUrl ? (
                            <img
                              src={imgUrl}
                              alt={product.name}
                              loading="lazy"
                              className="w-full aspect-[4/3] object-cover rounded-xl"
                            />
                          ) : (
                            <div className="w-full aspect-[4/3] rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container flex items-center justify-center text-light-outline dark:text-dark-outline">
                              <span className="material-symbols-outlined text-[28px]">
                                lunch_dining
                              </span>
                            </div>
                          )}
                        </div>
                        <div className="p-2.5 flex flex-col gap-1">
                          <h4 className="font-title text-[14px] font-semibold text-light-on-surface dark:text-dark-on-surface leading-snug">
                            {product.name}
                          </h4>
                          {product.description && (
                            <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant line-clamp-2">
                              {product.description}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="px-2.5 pb-2.5 pt-1 flex items-center justify-between gap-1">
                        <span className="text-[12.5px] font-bold tabular-nums text-light-on-surface dark:text-dark-on-surface">
                          {formatPrice(product.price)}
                        </span>
                        {qty === 0 ? (
                          <button
                            type="button"
                            aria-label="Savatga qo'shish"
                            onClick={() => onAddToCart(product)}
                            className="btn-press w-8 h-8 rounded-full bg-light-surface-container dark:bg-dark-surface-container text-light-primary dark:text-dark-primary flex items-center justify-center hover:bg-light-primary hover:text-light-on-primary dark:hover:bg-dark-primary dark:hover:text-dark-on-primary shrink-0"
                          >
                            <span className="material-symbols-outlined text-[18px]">add</span>
                          </button>
                        ) : (
                          <div className="flex items-center gap-0.5 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary px-1 py-0.5 shrink-0 animate-fade-in">
                            <button
                              type="button"
                              aria-label="Kamaytirish"
                              onClick={() => onRemoveFromCart(product.id)}
                              className="btn-press w-5 h-5 flex items-center justify-center rounded-full text-[13px] font-bold"
                            >
                              −
                            </button>
                            <span className="text-[11px] font-bold tabular-nums px-1">{qty}</span>
                            <button
                              type="button"
                              aria-label="Qo'shish"
                              onClick={() => onAddToCart(product)}
                              className="btn-press w-5 h-5 flex items-center justify-center rounded-full text-[13px] font-bold"
                            >
                              +
                            </button>
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* Floating Sticky Cart Bar */}
      {cartSummary.count > 0 && (
        <button
          type="button"
          onClick={onOpenCart}
          className="btn-press animate-cart-pop fixed bottom-20 left-1/2 -translate-x-1/2 w-[calc(100%-28px)] max-w-[390px] rounded-2xl bg-brand-coral text-white px-4 py-3.5 shadow-xl flex items-center justify-between z-30"
        >
          <span className="inline-flex items-center gap-2.5 font-semibold text-[14px]">
            <span className="material-symbols-outlined text-[20px]">shopping_bag</span>
            <span>Savat</span>
            <span className="rounded-full bg-white/25 px-2 py-0.5 text-[11px] font-bold tabular-nums">
              {cartSummary.count} ta
            </span>
          </span>
          <span className="font-bold text-[14.5px] tabular-nums">
            {formatPrice(cartSummary.subtotal)}
          </span>
        </button>
      )}
    </div>
  );
}
