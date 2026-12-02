import { useState } from "react";
import { api, ApiError, resolveMediaUrl } from "../api";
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
  const totalCount = items.reduce((s, i) => s + i.quantity, 0);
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
    <div
      className="animate-fade-in fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end justify-center"
      onClick={onClose}
    >
      <div
        className="animate-sheet-up w-full max-w-[430px] max-h-[90vh] rounded-t-3xl bg-light-background dark:bg-dark-background shadow-2xl border-t border-light-outline-variant/40 dark:border-dark-outline-variant/40 flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drag Handle */}
        <div className="pt-3 pb-1 flex justify-center shrink-0">
          <div className="w-10 h-1 rounded-full bg-light-outline-variant dark:bg-dark-outline-variant" />
        </div>

        {/* Sheet Header */}
        <header className="px-4 py-2.5 flex items-center justify-between border-b border-light-outline-variant/40 dark:border-dark-outline-variant/40 shrink-0">
          <div className="flex items-center gap-2">
            <h2 className="font-headline text-[20px] font-bold text-light-on-surface dark:text-dark-on-surface">
              Savat
            </h2>
            <span className="rounded-full bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant px-2 py-0.5 text-[11px] font-semibold tabular-nums">
              {totalCount} ta
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClearCart}
              className="btn-press inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-light-error dark:text-dark-error hover:bg-light-error-container/50 dark:hover:bg-dark-error-container/30 text-[12px] font-semibold"
            >
              <span className="material-symbols-outlined text-[16px]">delete_sweep</span>
              <span>Tozalash</span>
            </button>
            <button
              type="button"
              aria-label="Yopish"
              onClick={onClose}
              className="btn-press inline-flex items-center justify-center w-9 h-9 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant"
            >
              <span className="material-symbols-outlined text-[18px]">close</span>
            </button>
          </div>
        </header>

        <form onSubmit={handleSubmit} className="p-4 overflow-y-auto flex flex-col gap-4">
          {/* Cart Items */}
          <section className="rounded-2xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant/60 dark:border-dark-outline-variant/50 divide-y divide-light-outline-variant/40 dark:divide-dark-outline-variant/40">
            {items.map((item) => {
              const imgUrl = resolveMediaUrl(item.product.image_url);
              return (
                <div key={item.product.id} className="p-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {imgUrl ? (
                      <img
                        src={imgUrl}
                        alt={item.product.name}
                        className="w-12 h-12 rounded-xl object-cover shrink-0"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container flex items-center justify-center text-light-outline dark:text-dark-outline shrink-0">
                        <span className="material-symbols-outlined text-[20px]">lunch_dining</span>
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="font-title text-[14px] font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
                        {item.product.name}
                      </div>
                      <div className="text-[12px] tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {formatPrice(item.product.price)}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container px-2 py-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onRemove(item.product.id)}
                      className="btn-press w-6 h-6 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface font-semibold flex items-center justify-center"
                    >
                      −
                    </button>
                    <span className="text-[12px] font-semibold tabular-nums px-1 text-light-on-surface dark:text-dark-on-surface">
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => onAdd(item.product)}
                      className="btn-press w-6 h-6 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-semibold flex items-center justify-center"
                    >
                      +
                    </button>
                  </div>
                </div>
              );
            })}
          </section>

          {/* Price Breakdown */}
          <section className="rounded-2xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant/60 dark:border-dark-outline-variant/50 p-3.5 flex flex-col gap-2">
            <div className="flex items-center justify-between text-[14px]">
              <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Taomlar
              </span>
              <span className="tabular-nums text-light-on-surface dark:text-dark-on-surface">
                {formatPrice(subtotal)}
              </span>
            </div>
            <div className="flex items-center justify-between text-[14px]">
              <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Yetkazib berish
              </span>
              <span className="tabular-nums text-light-on-surface dark:text-dark-on-surface">
                {formatPrice(deliveryFee)}
              </span>
            </div>
            <div className="pt-2 border-t border-light-outline-variant/40 dark:border-dark-outline-variant/40 flex items-center justify-between">
              <span className="font-title text-[16px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                Jami
              </span>
              <span className="font-title text-[18px] font-bold tabular-nums text-light-primary dark:text-dark-primary">
                {formatPrice(total)}
              </span>
            </div>
            {belowMin && (
              <p className="text-[12px] font-semibold text-warning">
                Minimal buyurtma summasi: {formatPrice(restaurant.min_order_amount)}
              </p>
            )}
          </section>

          {/* Address & Phone */}
          <section className="flex flex-col gap-3">
            <label className="flex flex-col gap-1.5">
              <span className="text-[12px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Yetkazib berish manzili
              </span>
              {addresses.length > 0 && (
                <select
                  value={selectedAddressId}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSelectedAddressId(val === "custom" ? "custom" : Number(val));
                  }}
                  className="w-full rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2.5 text-[14px] text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary"
                >
                  {addresses.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.title ? `${a.title}: ` : ""}
                      {a.address_text}
                    </option>
                  ))}
                  <option value="custom">+ Boshqa manzil kiritish...</option>
                </select>
              )}
              {selectedAddressId === "custom" && (
                <input
                  type="text"
                  placeholder="Tuman, ko'cha, uy va xonadon raqami"
                  value={customAddress}
                  onChange={(e) => setCustomAddress(e.target.value)}
                  required
                  className="w-full rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-3.5 py-2.5 text-[14px] text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline dark:placeholder:text-dark-outline focus:outline-none focus:border-light-primary"
                />
              )}
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-[12px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Telefon raqam
              </span>
              <input
                type="tel"
                inputMode="tel"
                placeholder="+998XXXXXXXXX"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                required
                className="w-full rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-3.5 py-2.5 text-[14px] tabular-nums text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline dark:placeholder:text-dark-outline focus:outline-none focus:border-light-primary"
              />
            </label>
          </section>

          {/* Payment Method Segmented Toggle */}
          <section className="flex flex-col gap-2.5">
            <span className="text-[12px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
              To'lov usuli
            </span>
            <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-light-surface-container dark:bg-dark-surface-container">
              <button
                type="button"
                onClick={() => setPaymentMethod("CASH")}
                className={`btn-press rounded-xl px-3 py-2 text-[12px] font-semibold ${
                  paymentMethod === "CASH"
                    ? "bg-light-surface-container-lowest dark:bg-dark-surface-container-highest text-light-on-surface dark:text-dark-on-surface shadow-sm"
                    : "text-light-on-surface-variant dark:text-dark-on-surface-variant"
                }`}
              >
                Naqd pul
              </button>
              <button
                type="button"
                onClick={() => setPaymentMethod("CARD_ONLINE")}
                className={`btn-press rounded-xl px-3 py-2 text-[12px] font-semibold ${
                  paymentMethod === "CARD_ONLINE"
                    ? "bg-light-surface-container-lowest dark:bg-dark-surface-container-highest text-light-on-surface dark:text-dark-on-surface shadow-sm"
                    : "text-light-on-surface-variant dark:text-dark-on-surface-variant"
                }`}
              >
                Karta bilan
              </button>
            </div>

            {paymentMethod === "CARD_ONLINE" && (
              <div className="animate-fade-in rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container p-3 flex flex-col gap-2.5">
                {cards.length > 0 && (
                  <select
                    value={selectedCardId}
                    onChange={(e) => setSelectedCardId(e.target.value)}
                    className="w-full rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 font-mono text-[13px] text-light-on-surface dark:text-dark-on-surface"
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
                  <div className="flex flex-col gap-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      placeholder="8600 0000 0000 0000"
                      value={newCardNumber}
                      onChange={(e) => setNewCardNumber(formatCardInput(e.target.value))}
                      className="w-full rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 font-mono text-[13px] text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline dark:placeholder:text-dark-outline"
                    />
                    <input
                      type="text"
                      placeholder="Karta nomi (masalan: Shaxsiy Humo)"
                      value={newCardLabel}
                      onChange={(e) => setNewCardLabel(e.target.value)}
                      className="w-full rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 text-[13px] text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline dark:placeholder:text-dark-outline"
                    />
                  </div>
                )}
              </div>
            )}
          </section>

          <label className="flex flex-col gap-1.5">
            <span className="text-[12px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Izoh (ixtiyoriy)
            </span>
            <textarea
              rows={2}
              placeholder="Domofon kodi, qo'shimcha istaklar..."
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              className="w-full rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 text-[13.5px] text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline dark:placeholder:text-dark-outline focus:outline-none focus:border-light-primary"
            />
          </label>

          {error && (
            <div className="rounded-xl bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container px-3 py-2.5 text-[13px] font-medium">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || belowMin}
            className="btn-press w-full rounded-2xl bg-brand-coral text-white py-3.5 px-4 font-bold text-[15px] shadow-md disabled:opacity-50"
          >
            {submitting ? "Yuborilmoqda..." : `Buyurtma berish • ${formatPrice(total)}`}
          </button>
        </form>
      </div>
    </div>
  );
}
