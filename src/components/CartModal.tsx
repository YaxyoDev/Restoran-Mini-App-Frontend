import { useState } from "react";
import { CreditCard, Minus, Plus, Trash2, X } from "lucide-react";
import { api, ApiError } from "../api";
import { triggerHaptic } from "../telegram";
import type { Address, CartItem, Order, PaymentMethod, Restaurant, User } from "../types";
import { addSavedCard, formatCardInput, loadSavedCards, type SavedCard } from "../utils/cards";
import { formatPrice } from "../utils/format";

interface CartModalProps {
  open: boolean;
  onClose: () => void;
  restaurant: Restaurant | null;
  cart: Record<number, CartItem>;
  onAdd: (item: CartItem["product"]) => void;
  onRemove: (productId: number) => void;
  onClearCart: () => void;
  user: User | null;
  addresses: Address[];
  onOrderCreated: (order: Order) => void;
}

export function CartModal({
  open,
  onClose,
  restaurant,
  cart,
  onAdd,
  onRemove,
  onClearCart,
  user,
  addresses,
  onOrderCreated,
}: CartModalProps) {
  const defaultAddr = addresses.find((a) => a.is_default) ?? addresses[0];
  const [selectedAddressId, setSelectedAddressId] = useState<number | "custom">(
    defaultAddr ? defaultAddr.id : "custom"
  );
  const [customAddress, setCustomAddress] = useState("");
  const [phone, setPhone] = useState(user?.phone ?? "");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("CASH");
  const [cards, setCards] = useState<SavedCard[]>(() => loadSavedCards());
  const [selectedCardId, setSelectedCardId] = useState<string>(
    () => loadSavedCards()[0]?.id ?? "new"
  );
  const [newCardNumber, setNewCardNumber] = useState("");
  const [newCardLabel, setNewCardLabel] = useState("");
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open || !restaurant) return null;

  const items = Object.values(cart);
  const subtotal = items.reduce((sum, i) => sum + i.product.price * i.quantity, 0);
  const deliveryFee = restaurant.delivery_fee;
  const total = subtotal + deliveryFee;
  const belowMin = subtotal < restaurant.min_order_amount;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!user) {
      setError("Buyurtma berish uchun avval tizimga kiring.");
      return;
    }
    if (items.length === 0) {
      setError("Savat bo'sh.");
      return;
    }
    if (belowMin) {
      setError(`Minimal buyurtma summasi ${formatPrice(restaurant.min_order_amount)}.`);
      return;
    }

    const effectivePhone = (phone || user.phone || "").trim();
    if (!effectivePhone) {
      setError("Telefon raqamini kiriting.");
      return;
    }

    const useSavedAddress = selectedAddressId !== "custom";
    if (!useSavedAddress && customAddress.trim().length < 3) {
      setError("Yetkazib berish manzilini kiriting.");
      return;
    }

    let finalComment = comment.trim();
    if (paymentMethod === "CARD_ONLINE") {
      let chosenCard = cards.find((c) => c.id === selectedCardId);
      if (!chosenCard || selectedCardId === "new") {
        try {
          chosenCard = addSavedCard(newCardNumber, newCardLabel);
          setCards(loadSavedCards());
          setSelectedCardId(chosenCard.id);
          setNewCardNumber("");
          setNewCardLabel("");
        } catch (err) {
          setError(err instanceof Error ? err.message : "Karta raqami noto'g'ri.");
          return;
        }
      }
      const cardNote = `Karta: ${chosenCard.label} (${chosenCard.masked})`;
      finalComment = finalComment ? `${cardNote} | ${finalComment}` : cardNote;
    }

    setSubmitting(true);
    try {
      const order = await api.createOrder({
        restaurant_id: restaurant.id,
        items: items.map((i) => ({ product_id: i.product.id, quantity: i.quantity })),
        payment_method: paymentMethod,
        address_id: useSavedAddress ? selectedAddressId : undefined,
        address_text: useSavedAddress ? undefined : customAddress.trim(),
        phone: effectivePhone,
        comment: finalComment || undefined,
      });
      triggerHaptic("success");
      onClearCart();
      onOrderCreated(order);
    } catch (err) {
      triggerHaptic("error");
      setError(err instanceof ApiError ? err.message : "Buyurtma yuborishda xatolik yuz berdi.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>Savat — {restaurant.name}</h3>
          <button type="button" className="icon-btn" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="modal-body">
          <div className="cart-items">
            {items.map((item) => (
              <div key={item.product.id} className="cart-item-row">
                <div className="cart-item-info">
                  <div className="cart-item-name">{item.product.name}</div>
                  <div className="muted">
                    {formatPrice(item.product.price)} × {item.quantity}
                  </div>
                </div>
                <div className="qty-control">
                  <button type="button" onClick={() => onRemove(item.product.id)}>
                    <Minus size={14} />
                  </button>
                  <span>{item.quantity}</span>
                  <button type="button" onClick={() => onAdd(item.product)}>
                    <Plus size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="cart-clear-row">
            <button type="button" className="btn-link-danger" onClick={onClearCart}>
              <Trash2 size={14} /> Savatni tozalash
            </button>
          </div>

          <div className="summary-card">
            <div className="summary-row">
              <span>Taomlar</span>
              <span>{formatPrice(subtotal)}</span>
            </div>
            <div className="summary-row">
              <span>Yetkazib berish</span>
              <span>{formatPrice(deliveryFee)}</span>
            </div>
            <div className="summary-row summary-total">
              <span>Jami</span>
              <span>{formatPrice(total)}</span>
            </div>
            {belowMin && (
              <div className="warn-text">
                Minimal buyurtma summasi: {formatPrice(restaurant.min_order_amount)}
              </div>
            )}
          </div>

          <div className="form-group">
            <label>Yetkazib berish manzili</label>
            {addresses.length > 0 && (
              <select
                value={selectedAddressId}
                onChange={(e) => {
                  const val = e.target.value;
                  setSelectedAddressId(val === "custom" ? "custom" : Number(val));
                }}
              >
                {addresses.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.title ? `${a.title}: ` : ""}
                    {a.address_text}
                  </option>
                ))}
                <option value="custom">+ Boshqa manzil kiritish</option>
              </select>
            )}
            {selectedAddressId === "custom" && (
              <input
                type="text"
                placeholder="Ko'cha, uy, mo'ljal..."
                value={customAddress}
                onChange={(e) => setCustomAddress(e.target.value)}
                required
              />
            )}
          </div>

          <div className="form-group">
            <label>Telefon raqami</label>
            <input
              type="tel"
              placeholder="+998901234567"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              required
            />
          </div>

          <div className="form-group">
            <label>To'lov turi</label>
            <div className="segmented">
              <button
                type="button"
                className={paymentMethod === "CASH" ? "active" : ""}
                onClick={() => setPaymentMethod("CASH")}
              >
                Naqd pul
              </button>
              <button
                type="button"
                className={paymentMethod === "CARD_ONLINE" ? "active" : ""}
                onClick={() => setPaymentMethod("CARD_ONLINE")}
              >
                Karta bilan
              </button>
            </div>
          </div>

          {paymentMethod === "CARD_ONLINE" && (
            <div className="form-group">
              <label>To'lov kartasi</label>
              {cards.length > 0 && (
                <select
                  value={selectedCardId}
                  onChange={(e) => setSelectedCardId(e.target.value)}
                >
                  {cards.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label} — {c.masked}
                    </option>
                  ))}
                  <option value="new">+ Yangi karta qo'shish</option>
                </select>
              )}
              {(cards.length === 0 || selectedCardId === "new") && (
                <div className="stack-form">
                  <div className="search-box" style={{ padding: "8px 12px" }}>
                    <CreditCard size={16} />
                    <input
                      type="text"
                      inputMode="numeric"
                      placeholder="8600 0000 0000 0000"
                      value={newCardNumber}
                      onChange={(e) => setNewCardNumber(formatCardInput(e.target.value))}
                    />
                  </div>
                  <input
                    type="text"
                    placeholder="Karta nomi (ixtiyoriy, masalan: Uzcard)"
                    value={newCardLabel}
                    onChange={(e) => setNewCardLabel(e.target.value)}
                  />
                </div>
              )}
            </div>
          )}

          <div className="form-group">
            <label>Izoh (ixtiyoriy)</label>
            <textarea
              rows={2}
              placeholder="Domofon kodi, qo'shimcha istaklar..."
              value={comment}
              onChange={(e) => setComment(e.target.value)}
            />
          </div>

          {error && <div className="error-banner">{error}</div>}

          <button
            type="submit"
            className="btn-primary btn-full"
            disabled={submitting || belowMin}
          >
            {submitting ? "Yuborilmoqda..." : `Buyurtma berish • ${formatPrice(total)}`}
          </button>
        </form>
      </div>
    </div>
  );
}
