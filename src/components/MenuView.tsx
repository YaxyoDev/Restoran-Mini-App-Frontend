import { useMemo, useState } from "react";
import { Clock, Minus, Plus, Search, ShoppingBag, Store, Truck, UtensilsCrossed } from "lucide-react";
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
}

export function MenuView({
  restaurant,
  categories,
  loading,
  cart,
  onAddToCart,
  onRemoveFromCart,
  onOpenCart,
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

  if (!restaurant && !loading) {
    return (
      <div className="empty-state">
        <Store size={42} />
        <p>Restoran hali sozlanmagan. Admin bo'limidan restoran qo'shing.</p>
      </div>
    );
  }

  return (
    <div className="page-content">
      {restaurant && (
        <div className="hero-card">
          <div className="hero-top">
            <div>
              <div className="hero-title">{restaurant.name}</div>
              {restaurant.description && (
                <div className="hero-desc">{restaurant.description}</div>
              )}
            </div>
            <span className="hero-badge">
              {restaurant.is_active ? "Ochiq" : "Yopiq"}
            </span>
          </div>
          <div className="hero-meta">
            <span className="hero-pill">
              <Clock size={13} />
              {restaurant.open_time && restaurant.close_time
                ? `${restaurant.open_time.slice(0, 5)}–${restaurant.close_time.slice(0, 5)}`
                : "24/7"}
            </span>
            <span className="hero-pill">
              <Truck size={13} />
              {restaurant.delivery_fee > 0 ? formatPrice(restaurant.delivery_fee) : "Bepul"}
            </span>
            {restaurant.min_order_amount > 0 && (
              <span className="hero-pill">
                Min: {formatPrice(restaurant.min_order_amount)}
              </span>
            )}
          </div>
        </div>
      )}

      <div className="search-box">
        <Search size={17} />
        <input
          type="text"
          placeholder="Taom yoki ichimlik qidirish..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {categories.length > 0 && (
        <div className="category-strip">
          <button
            type="button"
            className={`chip ${activeCategoryId === "all" ? "chip-active" : ""}`}
            onClick={() => setActiveCategoryId("all")}
          >
            Barchasi
          </button>
          {categories.map((c) => (
            <button
              key={c.id}
              type="button"
              className={`chip ${activeCategoryId === c.id ? "chip-active" : ""}`}
              onClick={() => setActiveCategoryId(c.id)}
            >
              {c.name}
            </button>
          ))}
        </div>
      )}

      {loading ? (
        <div className="loading-box">Menyu yuklanmoqda...</div>
      ) : filteredCategories.length === 0 ? (
        <div className="empty-state">
          <UtensilsCrossed size={38} />
          <p>Hozircha taomlar topilmadi.</p>
        </div>
      ) : (
        <div className="menu-sections">
          {filteredCategories.map((cat) => (
            <section key={cat.id} className="menu-section">
              <h3 className="section-title">{cat.name}</h3>
              <div className="product-grid">
                {cat.products.map((product) => {
                  const qty = cart[product.id]?.quantity ?? 0;
                  return (
                    <article key={product.id} className="product-card">
                      <div className="product-img-wrap">
                        {resolveMediaUrl(product.image_url) ? (
                          <img
                            src={resolveMediaUrl(product.image_url)!}
                            alt={product.name}
                            className="product-img"
                            loading="lazy"
                          />
                        ) : (
                          <div className="product-img-placeholder">
                            <UtensilsCrossed size={28} />
                          </div>
                        )}
                      </div>
                      <div className="product-body">
                        <div className="product-name">{product.name}</div>
                        {product.description && (
                          <div className="product-desc">{product.description}</div>
                        )}
                        <div className="product-footer">
                          <span className="product-price">{formatPrice(product.price)}</span>
                          {qty === 0 ? (
                            <button
                              type="button"
                              className="btn-add"
                              onClick={() => onAddToCart(product)}
                            >
                              <Plus size={15} />
                            </button>
                          ) : (
                            <div className="qty-control">
                              <button
                                type="button"
                                onClick={() => onRemoveFromCart(product.id)}
                              >
                                <Minus size={13} />
                              </button>
                              <span>{qty}</span>
                              <button type="button" onClick={() => onAddToCart(product)}>
                                <Plus size={13} />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      {cartSummary.count > 0 && (
        <button type="button" className="floating-cart-btn" onClick={onOpenCart}>
          <span className="floating-cart-left">
            <ShoppingBag size={18} />
            <span>Savat</span>
            <span className="cart-count-badge">{cartSummary.count} ta</span>
          </span>
          <span>{formatPrice(cartSummary.subtotal)}</span>
        </button>
      )}
    </div>
  );
}
