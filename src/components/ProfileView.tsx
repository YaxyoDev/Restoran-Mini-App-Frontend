import { useState } from "react";
import { api, ApiError } from "../api";
import { triggerHaptic } from "../telegram";
import type { Address, User } from "../types";
import {
  addSavedCard,
  formatCardInput,
  loadSavedCards,
  removeSavedCard,
  type SavedCard,
} from "../utils/cards";

interface ProfileViewProps {
  user: User | null;
  addresses: Address[];
  onUserUpdated: (user: User) => void;
  onAddressesChanged: () => void;
  onDevAuth: (initDataOrToken: string, mode: "initData" | "jwt") => Promise<void>;
}

export function ProfileView({
  user,
  addresses,
  onUserUpdated,
  onAddressesChanged,
  onDevAuth,
}: ProfileViewProps) {
  const [fullName, setFullName] = useState(user?.full_name ?? "");
  const [phone, setPhone] = useState(user?.phone ?? "");
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [profileErr, setProfileErr] = useState<string | null>(null);

  const [newTitle, setNewTitle] = useState("");
  const [newAddrText, setNewAddrText] = useState("");
  const [addingAddr, setAddingAddr] = useState(false);

  const [cards, setCards] = useState<SavedCard[]>(() => loadSavedCards());
  const [cardNumber, setCardNumber] = useState("");
  const [cardLabel, setCardLabel] = useState("");
  const [cardErr, setCardErr] = useState<string | null>(null);

  const [devInput, setDevInput] = useState("");
  const [devMode, setDevMode] = useState<"initData" | "jwt">("initData");

  if (!user) {
    return (
      <div className="flex flex-col gap-4 pt-2 animate-fade-up">
        <div className="rounded-2xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant/60 dark:border-dark-outline-variant/50 shadow-sm p-4 flex flex-col gap-3">
          <h2 className="font-headline text-[18px] font-bold text-light-on-surface dark:text-dark-on-surface">
            Telegram orqali kirish
          </h2>
          <p className="text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Ilova Telegram Mini App ichida ochilganda avtomatik kiriladi. Brauzerda test qilish
            uchun initData yoki JWT token kiriting:
          </p>
          <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-light-surface-container dark:bg-dark-surface-container">
            <button
              type="button"
              onClick={() => setDevMode("initData")}
              className={`btn-press rounded-xl py-2 text-[12px] font-semibold ${
                devMode === "initData"
                  ? "bg-light-surface-container-lowest dark:bg-dark-surface-container-highest text-light-on-surface dark:text-dark-on-surface shadow-sm"
                  : "text-light-on-surface-variant dark:text-dark-on-surface-variant"
              }`}
            >
              initData
            </button>
            <button
              type="button"
              onClick={() => setDevMode("jwt")}
              className={`btn-press rounded-xl py-2 text-[12px] font-semibold ${
                devMode === "jwt"
                  ? "bg-light-surface-container-lowest dark:bg-dark-surface-container-highest text-light-on-surface dark:text-dark-on-surface shadow-sm"
                  : "text-light-on-surface-variant dark:text-dark-on-surface-variant"
              }`}
            >
              JWT Token
            </button>
          </div>
          <textarea
            rows={3}
            placeholder={devMode === "initData" ? "query_id=...&user=...&hash=..." : "eyJhbG..."}
            value={devInput}
            onChange={(e) => setDevInput(e.target.value)}
            className="w-full rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 text-[13px] text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline dark:placeholder:text-dark-outline"
          />
          <button
            type="button"
            onClick={() => void onDevAuth(devInput.trim(), devMode)}
            className="btn-press w-full rounded-xl bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary py-2.5 font-semibold text-[14px]"
          >
            Kirish
          </button>
        </div>
      </div>
    );
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileMsg(null);
    setProfileErr(null);
    try {
      const updated = await api.updateMe({
        full_name: fullName.trim() || undefined,
        phone: phone.trim() || undefined,
      });
      triggerHaptic("success");
      onUserUpdated(updated);
      setProfileMsg("Profil saqlandi");
    } catch (err) {
      triggerHaptic("error");
      setProfileErr(err instanceof ApiError ? err.message : "Saqlashda xatolik");
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newAddrText.trim().length < 3) return;
    setAddingAddr(true);
    try {
      await api.createAddress({
        title: newTitle.trim() || undefined,
        address_text: newAddrText.trim(),
        is_default: addresses.length === 0,
      });
      setNewTitle("");
      setNewAddrText("");
      triggerHaptic("success");
      onAddressesChanged();
    } finally {
      setAddingAddr(false);
    }
  };

  const handleSetDefault = async (id: number) => {
    await api.setDefaultAddress(id);
    triggerHaptic("light");
    onAddressesChanged();
  };

  const handleDeleteAddress = async (id: number) => {
    await api.deleteAddress(id);
    triggerHaptic("light");
    onAddressesChanged();
  };

  const handleAddCard = (e: React.FormEvent) => {
    e.preventDefault();
    setCardErr(null);
    try {
      addSavedCard(cardNumber, cardLabel);
      setCards(loadSavedCards());
      setCardNumber("");
      setCardLabel("");
      triggerHaptic("success");
    } catch (err) {
      triggerHaptic("error");
      setCardErr(err instanceof Error ? err.message : "Karta qo'shishda xatolik");
    }
  };

  const handleDeleteCard = (id: string) => {
    setCards(removeSavedCard(id));
    triggerHaptic("light");
  };

  return (
    <div className="flex flex-col gap-4 animate-fade-up">
      <header className="pt-2">
        <h1 className="font-headline text-[24px] font-bold text-light-on-surface dark:text-dark-on-surface">
          Profil
        </h1>
      </header>

      {/* User Header Card */}
      <section className="rounded-2xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant/60 dark:border-dark-outline-variant/50 shadow-sm p-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-full bg-light-surface-container dark:bg-dark-surface-container text-light-primary dark:text-dark-primary border-2 border-brand-coral flex items-center justify-center">
            <span className="material-symbols-outlined text-[24px]">person</span>
          </div>
          <div>
            <h2 className="font-title text-[16px] font-semibold text-light-on-surface dark:text-dark-on-surface">
              {user.full_name}
            </h2>
            <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {user.username ? `@${user.username}` : `ID: ${user.telegram_id}`}
            </p>
          </div>
        </div>
        <span className="rounded-full bg-light-surface-container dark:bg-dark-surface-container text-light-primary dark:text-dark-primary px-3 py-1 text-[11px] font-semibold">
          {user.role === "ADMIN" ? "Admin" : "Mijoz"}
        </span>
      </section>

      {/* Profile Edit Form */}
      <section className="rounded-2xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant/60 dark:border-dark-outline-variant/50 shadow-sm p-4 flex flex-col gap-3">
        <h2 className="font-title text-[16px] font-semibold text-light-on-surface dark:text-dark-on-surface">
          Shaxsiy ma'lumotlar
        </h2>
        <form onSubmit={handleSaveProfile} className="flex flex-col gap-3">
          <label className="flex flex-col gap-1">
            <span className="text-[12px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Ism-familiya
            </span>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
              className="w-full rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3.5 py-2.5 text-[14px] text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[12px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Telefon
            </span>
            <input
              type="tel"
              inputMode="tel"
              placeholder="+998XXXXXXXXX"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3.5 py-2.5 text-[14px] tabular-nums text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline dark:placeholder:text-dark-outline focus:outline-none focus:border-light-primary"
            />
          </label>
          {profileErr && (
            <div className="rounded-xl bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container px-3 py-2 text-[12.5px] font-medium">
              {profileErr}
            </div>
          )}
          {profileMsg && (
            <div className="rounded-xl bg-success-container text-on-success-container px-3 py-2 text-[12.5px] font-medium">
              {profileMsg}
            </div>
          )}
          <button
            type="submit"
            disabled={savingProfile}
            className="btn-press w-full rounded-xl bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary px-4 py-2.5 font-semibold text-[14px]"
          >
            {savingProfile ? "Saqlanmoqda..." : "Saqlash"}
          </button>
        </form>
      </section>

      {/* Saved Addresses Card */}
      <section className="rounded-2xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant/60 dark:border-dark-outline-variant/50 shadow-sm p-4 flex flex-col gap-3">
        <h2 className="font-title text-[16px] font-semibold text-light-on-surface dark:text-dark-on-surface">
          Saqlangan manzillar
        </h2>

        {addresses.length === 0 ? (
          <p className="text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Saqlangan manzillar yo'q.
          </p>
        ) : (
          <div className="flex flex-col gap-2">
            {addresses.map((addr) => (
              <div
                key={addr.id}
                className="rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container p-3 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[13.5px] font-medium text-light-on-surface dark:text-dark-on-surface">
                      {addr.title ? `${addr.title}: ` : ""}
                      {addr.address_text}
                    </span>
                    {addr.is_default && (
                      <span className="rounded-full bg-success-container text-on-success-container px-2 py-0.5 text-[10.5px] font-semibold">
                        Asosiy
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {!addr.is_default && (
                    <button
                      type="button"
                      aria-label="Asosiy qilish"
                      onClick={() => void handleSetDefault(addr.id)}
                      className="btn-press p-1.5 text-light-outline dark:text-dark-outline hover:text-light-primary"
                    >
                      <span className="material-symbols-outlined text-[18px]">star</span>
                    </button>
                  )}
                  <button
                    type="button"
                    aria-label="O'chirish"
                    onClick={() => void handleDeleteAddress(addr.id)}
                    className="btn-press p-1.5 text-light-outline dark:text-dark-outline hover:text-light-error"
                  >
                    <span className="material-symbols-outlined text-[18px]">delete</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <form
          onSubmit={handleAddAddress}
          className="pt-2 border-t border-light-outline-variant/40 dark:border-dark-outline-variant/40 flex flex-col gap-2"
        >
          <input
            type="text"
            placeholder="Nomi (masalan: Uy, Ish)"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            className="w-full rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 text-[13px] text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline dark:placeholder:text-dark-outline"
          />
          <div className="flex items-center gap-2">
            <input
              type="text"
              placeholder="Yangi manzil (tuman, ko'cha, uy)..."
              value={newAddrText}
              onChange={(e) => setNewAddrText(e.target.value)}
              required
              className="flex-1 rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 text-[13px] text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline dark:placeholder:text-dark-outline"
            />
            <button
              type="submit"
              disabled={addingAddr}
              className="btn-press rounded-xl bg-light-surface-container dark:bg-dark-surface-container text-light-primary dark:text-dark-primary px-3 py-2 text-[12px] font-semibold shrink-0"
            >
              + Qo'shish
            </button>
          </div>
        </form>
      </section>

      {/* Saved Payment Cards */}
      <section className="rounded-2xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant/60 dark:border-dark-outline-variant/50 shadow-sm p-4 flex flex-col gap-3">
        <h2 className="font-title text-[16px] font-semibold text-light-on-surface dark:text-dark-on-surface">
          To'lov kartalari
        </h2>

        {cards.length === 0 ? (
          <p className="text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Saqlangan kartalar yo'q.
          </p>
        ) : (
          <div className="flex flex-col gap-2">
            {cards.map((card) => (
              <div
                key={card.id}
                className="rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container p-3 flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2.5">
                  <span className="material-symbols-outlined text-[20px] text-light-primary dark:text-dark-primary">
                    credit_card
                  </span>
                  <div>
                    <p className="text-[12.5px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                      {card.label}
                    </p>
                    <p className="font-mono text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {card.masked}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="Kartani o'chirish"
                  onClick={() => handleDeleteCard(card.id)}
                  className="btn-press p-1.5 text-light-outline dark:text-dark-outline hover:text-light-error"
                >
                  <span className="material-symbols-outlined text-[18px]">delete</span>
                </button>
              </div>
            ))}
          </div>
        )}

        <form
          onSubmit={handleAddCard}
          className="pt-2 border-t border-light-outline-variant/40 dark:border-dark-outline-variant/40 flex flex-col gap-2"
        >
          <input
            type="text"
            inputMode="numeric"
            maxLength={19}
            placeholder="Karta raqami (16 ta raqam)"
            value={cardNumber}
            onChange={(e) => setCardNumber(formatCardInput(e.target.value))}
            required
            className="w-full rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 font-mono text-[13px] text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline dark:placeholder:text-dark-outline"
          />
          <div className="flex items-center gap-2">
            <input
              type="text"
              placeholder="Karta nomi (masalan: Shaxsiy Humo)"
              value={cardLabel}
              onChange={(e) => setCardLabel(e.target.value)}
              className="flex-1 rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 text-[13px] text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline dark:placeholder:text-dark-outline"
            />
            <button
              type="submit"
              className="btn-press rounded-xl bg-light-surface-container dark:bg-dark-surface-container text-light-primary dark:text-dark-primary px-3 py-2 text-[12px] font-semibold shrink-0"
            >
              + Qo'shish
            </button>
          </div>
          {cardErr && (
            <div className="rounded-xl bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container px-3 py-2 text-[12.5px] font-medium">
              {cardErr}
            </div>
          )}
        </form>
      </section>
    </div>
  );
}
