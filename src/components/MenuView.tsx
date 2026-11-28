import { useMemo, useState } from "react";
import { Minus, Plus, Search, ShoppingBag, Store, UtensilsCrossed, Clock } from "lucide-react";
import type { CartItem, MenuCategory, Product, Restaurant } from "../types";
import { formatPrice } from "../utils/format";

interface MenuViewProps {
  restaurants: Restaurant[];
  selectedRestaurant: Restaurant | null;
  onSelectRestaurant: (restaurant: Restaurant) => void;
  categories: MenuCategory[];
  loading: boolean;
  cart: Record<number, CartItem>;
  onAddToCart: (product: Product) => void;
  onRemoveFromCart: (productId: number) => void;
  onOpenCart: () => void;
}

export function MenuView({
  restaurants,
  selectedRestaurant,
  onSelectRestaurant,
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

  if (restaurants.length === 0 && !loading) {
    return (
      <div className="empty-state">
        <Store size={40} />
        <p>Hozircha faol restoranlar mavjud emas.</p>
      </div>
    );
  }

  return (
    <div className="page-content">
      {restaurants.length > 1 && (
        <div className="restaurant-strip">
          {restaurants.map((r) => (
            <button
              key={r.id}
              type="button"
              className={`chip ${selectedRestaurant?.id === r.id ? "chip-active" : ""}`}
              onClick={() => {
                setActiveCategoryId("all");
                onSelectRestaurant(r);
              }}
            >
              {r.name}
            </button>
          ))}
        </div>
      )}

      {selectedRestaurant && (
        <div className="restaurant-banner">
          <div className="restaurant-banner-top">
            <div>
              <h2>{selectedRestaurant.name}</h2>
              {selectedRestaurant.description && (
                <p className="muted">{selectedRestaurant.description}</p>
              )}
            </div>
          </div>
          <div className="restaurant-meta">
            <span>
              <Clock size={14} />{" "}
              {selectedRestaurant.open_time && selectedRestaurant.close_time
                ? `${selectedRestaurant.open_time.slice(0, 5)}–${selectedRestaurant.close_time.slice(0, 5)}`
                : "24/7"}
            </span>
            <span>Yetkazib berish: {formatPrice(selectedRestaurant.delivery_fee)}</span>
            {selectedRestaurant.min_order_amount > 0 && (
              <span>Min: {formatPrice(selectedRestaurant.min_order_amount)}</span>
            )}
          </div>
        </div>
      )}

      <div className="search-box">
        <Search size={16} />
        <input
          type="text"
          placeholder="Taom qidirish..."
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
          <UtensilsCrossed size={36} />
          <p>Mos mahsulot topilmadi.</p>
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
                      {product.image_url ? (
                        <img
                          src={product.image_url}
                          alt={product.name}
                          className="product-img"
                          loading="lazy"
                        />
                      ) : (
                        <div className="product-img-placeholder">
                          <UtensilsCrossed size={24} />
                        </div>
                      )}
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
                              <Plus size={16} />
                            </button>
                          ) : (
                            <div className="qty-control">
                              <button
                                type="button"
                                onClick={() => onRemoveFromCart(product.id)}
                              >
                                <Minus size={14} />
                              </button>
                              <span>{qty}</span>
                              <button type="button" onClick={() => onAddToCart(product)}>
                                <Plus size={14} />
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
            <span>Savat ({cartSummary.count})</span>
          </span>
          <span className="floating-cart-price">{formatPrice(cartSummary.subtotal)}</span>
        </button>
      )}
    </div>
  );
}
