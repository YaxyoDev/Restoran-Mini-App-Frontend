import type {
  Address,
  Category,
  MenuCategory,
  Order,
  OrderStatus,
  OrderStatusBrief,
  PaymentMethod,
  Product,
  Restaurant,
  TokenResponse,
  User,
} from "./types";

const API_BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, "") ?? "";
const TOKEN_KEY = "restoran_jwt";

export function resolveMediaUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  if (url.startsWith("http://") || url.startsWith("https://")) return url;
  if (url.startsWith("/")) return `${API_BASE}${url}`;
  return url;
}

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
  if (init.body && !(init.body instanceof FormData) && !headers.has("Content-Type")) {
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

  getAdminMenu: (restaurantId: number) =>
    request<MenuCategory[]>(`/menu/restaurants/${restaurantId}/admin-full`),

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

  // Admin: Restoran va Menyu
  createRestaurant: (payload: {
    name: string;
    description?: string;
    phone?: string;
    open_time?: string;
    close_time?: string;
    delivery_fee?: number;
    min_order_amount?: number;
    notify_chat_id?: number;
  }) =>
    request<Restaurant>("/menu/restaurants", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateRestaurant: (
    restaurantId: number,
    payload: Partial<{
      name: string;
      description: string;
      phone: string;
      is_active: boolean;
      delivery_fee: number;
      min_order_amount: number;
      notify_chat_id: number;
    }>
  ) =>
    request<Restaurant>(`/menu/restaurants/${restaurantId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  getCategories: (restaurantId: number) =>
    request<Category[]>(`/menu/categories?restaurant_id=${restaurantId}`),

  createCategory: (payload: { restaurant_id: number; name: string; sort_order?: number }) =>
    request<Category>("/menu/categories", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateCategory: (
    categoryId: number,
    payload: Partial<{ name: string; sort_order: number; is_active: boolean }>
  ) =>
    request<Category>(`/menu/categories/${categoryId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  deleteCategory: (categoryId: number) =>
    request<void>(`/menu/categories/${categoryId}`, { method: "DELETE" }),

  uploadImage: (file: File) => {
    const formData = new FormData();
    formData.append("file", file);
    return request<{ image_url: string }>("/menu/upload-image", {
      method: "POST",
      body: formData,
    });
  },

  createProduct: (payload: {
    restaurant_id: number;
    category_id: number;
    name: string;
    description?: string;
    price: number;
    image_url?: string;
    is_available?: boolean;
  }) =>
    request<Product>("/menu/products", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateProduct: (
    productId: number,
    payload: Partial<{
      category_id: number;
      name: string;
      description: string;
      price: number;
      image_url: string;
      is_available: boolean;
    }>
  ) =>
    request<Product>(`/menu/products/${productId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  toggleProductAvailability: (productId: number, isAvailable: boolean) =>
    request<Product>(`/menu/products/${productId}/availability`, {
      method: "PATCH",
      body: JSON.stringify({ is_available: isAvailable }),
    }),

  deleteProduct: (productId: number) =>
    request<void>(`/menu/products/${productId}`, { method: "DELETE" }),

  // Admin: Buyurtmalar
  getStaffOrders: (restaurantId: number, status?: OrderStatus, limit = 50, offset = 0) => {
    const params = new URLSearchParams({
      restaurant_id: String(restaurantId),
      limit: String(limit),
      offset: String(offset),
    });
    if (status) params.set("status", status);
    return request<Order[]>(`/orders/staff/list?${params.toString()}`);
  },

  updateOrderStatus: (orderId: number, status: OrderStatus, reason?: string) =>
    request<Order>(`/orders/${orderId}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status, reason: reason || null }),
    }),

  assignCourier: (orderId: number, courierId: number) =>
    request<Order>(`/orders/${orderId}/assign-courier`, {
      method: "POST",
      body: JSON.stringify({ courier_id: courierId }),
    }),
};
