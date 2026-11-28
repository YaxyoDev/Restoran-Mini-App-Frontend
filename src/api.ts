import type {
  Address,
  MenuCategory,
  Order,
  OrderStatusBrief,
  PaymentMethod,
  Restaurant,
  TokenResponse,
  User,
} from "./types";

const API_BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, "") ?? "";
const TOKEN_KEY = "restoran_jwt";

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const token = getStoredToken();
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const res = await fetch(`${API_BASE}${path}`, { ...init, headers });
  if (res.status === 204) {
    return undefined as T;
  }

  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }

  if (!res.ok) {
    const detail =
      typeof data === "object" && data !== null && "detail" in data
        ? String((data as { detail: unknown }).detail)
        : `So'rov xatosi (${res.status})`;
    if (res.status === 401) {
      setStoredToken(null);
    }
    throw new ApiError(res.status, detail);
  }

  return data as T;
}

export const api = {
  authTelegram: (initData: string) =>
    request<TokenResponse>("/auth/telegram", {
      method: "POST",
      body: JSON.stringify({ init_data: initData }),
    }),

  getMe: () => request<User>("/auth/me"),

  updateMe: (payload: { full_name?: string; language?: string; phone?: string }) =>
    request<User>("/auth/me", {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  getAddresses: () => request<Address[]>("/auth/me/addresses"),

  createAddress: (payload: {
    title?: string;
    address_text: string;
    is_default?: boolean;
  }) =>
    request<Address>("/auth/me/addresses", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  setDefaultAddress: (addressId: number) =>
    request<Address>(`/auth/me/addresses/${addressId}/default`, {
      method: "PATCH",
    }),

  deleteAddress: (addressId: number) =>
    request<void>(`/auth/me/addresses/${addressId}`, {
      method: "DELETE",
    }),

  getRestaurants: () => request<Restaurant[]>("/menu/restaurants"),

  getRestaurantMenu: (restaurantId: number) =>
    request<MenuCategory[]>(`/menu/restaurants/${restaurantId}/full`),

  createOrder: (payload: {
    restaurant_id: number;
    items: { product_id: number; quantity: number }[];
    payment_method: PaymentMethod;
    address_id?: number;
    address_text?: string;
    phone?: string;
    comment?: string;
  }) =>
    request<Order>("/orders", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getMyOrders: (limit = 20, offset = 0) =>
    request<Order[]>(`/orders/my?limit=${limit}&offset=${offset}`),

  getOrderDetail: (orderId: number) => request<Order>(`/orders/${orderId}`),

  getOrderStatus: (orderId: number) =>
    request<OrderStatusBrief>(`/orders/${orderId}/status`),

  cancelOrder: (orderId: number, reason?: string) =>
    request<Order>(`/orders/${orderId}/cancel`, {
      method: "POST",
      body: JSON.stringify({ reason: reason || null }),
    }),
};
