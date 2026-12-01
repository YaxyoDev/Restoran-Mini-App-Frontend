import { useState } from "react";
import { CreditCard, MapPin, Plus, Star, Trash2, User as UserIcon } from "lucide-react";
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
      <div className="page-content">
        <div className="card">
          <h3>Telegram orqali kirish</h3>
          <p className="muted">
            Ilova Telegram Mini App ichida ochilganda avtomatik kiriladi. Brauzerda test qilish
            uchun initData yoki JWT token kiriting:
          </p>
          <div className="segmented" style={{ marginBottom: 12 }}>
            <button
              type="button"
              className={devMode === "initData" ? "active" : ""}
              onClick={() => setDevMode("initData")}
            >
              initData
            </button>
            <button
              type="button"
              className={devMode === "jwt" ? "active" : ""}
              onClick={() => setDevMode("jwt")}
            >
              JWT Token
            </button>
          </div>
          <textarea
            rows={3}
            placeholder={devMode === "initData" ? "query_id=...&user=...&hash=..." : "eyJhbG..."}
            value={devInput}
            onChange={(e) => setDevInput(e.target.value)}
          />
          <button
            type="button"
            className="btn-primary btn-full"
            style={{ marginTop: 10 }}
            onClick={() => void onDevAuth(devInput.trim(), devMode)}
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
    <div className="page-content">
      <div className="card">
        <div className="profile-header">
          <div className="avatar-circle">
            <UserIcon size={24} />
          </div>
          <div>
            <h3>{user.full_name}</h3>
            <div className="muted">
              {user.username ? `@${user.username}` : `ID: ${user.telegram_id}`} • {user.role}
            </div>
          </div>
        </div>

        <form onSubmit={handleSaveProfile} className="stack-form">
          <div className="form-group">
            <label>Ism-familiya</label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
            />
          </div>
          <div className="form-group">
            <label>Telefon (+998XXXXXXXXX)</label>
            <input
              type="tel"
              placeholder="+998901234567"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </div>
          {profileErr && <div className="error-banner">{profileErr}</div>}
          {profileMsg && <div className="success-banner">{profileMsg}</div>}
          <button type="submit" className="btn-primary" disabled={savingProfile}>
            {savingProfile ? "Saqlanmoqda..." : "Saqlash"}
          </button>
        </form>
      </div>

      <div className="card">
        <h3 style={{ marginBottom: 10 }}>Saqlangan manzillar</h3>

        {addresses.length === 0 ? (
          <p className="muted">Saqlangan manzillar yo'q.</p>
        ) : (
          <div className="address-list">
            {addresses.map((addr) => (
              <div key={addr.id} className="address-row">
                <div className="address-info">
                  <div className="address-title">
                    <MapPin size={14} />
                    <span>{addr.title || "Manzil"}</span>
                    {addr.is_default && <span className="default-pill">Asosiy</span>}
                  </div>
                  <div className="muted">{addr.address_text}</div>
                </div>
                <div className="address-actions">
                  {!addr.is_default && (
                    <button
                      type="button"
                      className="icon-btn"
                      title="Asosiy qilish"
                      onClick={() => void handleSetDefault(addr.id)}
                    >
                      <Star size={16} />
                    </button>
                  )}
                  <button
                    type="button"
                    className="icon-btn danger"
                    title="O'chirish"
                    onClick={() => void handleDeleteAddress(addr.id)}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <form onSubmit={handleAddAddress} className="stack-form" style={{ marginTop: 14 }}>
          <div className="form-group">
            <input
              type="text"
              placeholder="Nomi (masalan: Uy, Ish)"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
            />
          </div>
          <div className="form-group">
            <input
              type="text"
              placeholder="Yangi manzil (ko'cha, uy, mo'ljal)"
              value={newAddrText}
              onChange={(e) => setNewAddrText(e.target.value)}
              required
            />
          </div>
          <button type="submit" className="btn-secondary" disabled={addingAddr}>
            <Plus size={16} /> Manzil qo'shish
          </button>
        </form>
      </div>

      <div className="card">
        <h3 style={{ marginBottom: 10 }}>To'lov kartalari</h3>

        {cards.length === 0 ? (
          <p className="muted">Saqlangan kartalar yo'q.</p>
        ) : (
          <div className="address-list">
            {cards.map((card) => (
              <div key={card.id} className="address-row">
                <div className="address-info">
                  <div className="address-title">
                    <CreditCard size={14} />
                    <span>{card.label}</span>
                  </div>
                  <div className="muted">{card.masked}</div>
                </div>
                <button
                  type="button"
                  className="icon-btn danger"
                  title="O'chirish"
                  onClick={() => handleDeleteCard(card.id)}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
          </div>
        )}

        <form onSubmit={handleAddCard} className="stack-form" style={{ marginTop: 14 }}>
          <input
            type="text"
            inputMode="numeric"
            placeholder="8600 0000 0000 0000"
            value={cardNumber}
            onChange={(e) => setCardNumber(formatCardInput(e.target.value))}
            required
          />
          <input
            type="text"
            placeholder="Karta nomi (ixtiyoriy, masalan: Humo)"
            value={cardLabel}
            onChange={(e) => setCardLabel(e.target.value)}
          />
          {cardErr && <div className="error-banner">{cardErr}</div>}
          <button type="submit" className="btn-secondary">
            <Plus size={16} /> Karta qo'shish
          </button>
        </form>
      </div>
    </div>
  );
}
