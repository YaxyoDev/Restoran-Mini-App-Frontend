export type UserRole = "CUSTOMER" | "COURIER" | "ADMIN";
export type OrderStatus =
  | "NEW"
  | "ACCEPTED"
  | "PREPARING"
  | "ON_THE_WAY"
  | "DELIVERED"
  | "CANCELLED";
export type PaymentMethod = "CASH" | "CARD_ONLINE";
export type PaymentStatus = "PENDING" | "PAID" | "FAILED" | "REFUNDED";

export interface User {
  id: number;
  telegram_id: number;
  full_name: string;
  username: string | null;
  phone: string | null;
  language: string;
  role: UserRole;
  is_active: boolean;
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export interface Address {
  id: number;
  user_id: number;
  title: string | null;
  address_text: string;
  latitude: number | null;
  longitude: number | null;
  is_default: boolean;
  created_at: string;
}

export interface Restaurant {
  id: number;
  name: string;
  description: string | null;
  phone: string | null;
  logo_url: string | null;
  open_time: string | null;
  close_time: string | null;
  is_active: boolean;
  delivery_fee: number;
  min_order_amount: number;
}

export interface Product {
  id: number;
  restaurant_id: number;
  category_id: number;
  name: string;
  description: string | null;
  price: number;
  image_url: string | null;
  is_available: boolean;
  sort_order: number;
}

export interface Category {
  id: number;
  restaurant_id: number;
  name: string;
  sort_order: number;
  is_active: boolean;
}

export interface MenuCategory {
  id: number;
  restaurant_id: number;
  name: string;
  sort_order: number;
  is_active: boolean;
  products: Product[];
}

export interface OrderItem {
  id: number;
  product_id: number | null;
  product_name: string;
  unit_price: number;
  quantity: number;
}

export interface OrderStatusLog {
  id: number;
  status: OrderStatus;
  changed_by_user_id: number | null;
  created_at: string;
}

export interface Order {
  id: number;
  restaurant_id: number;
  user_id: number;
  courier_id: number | null;
  status: OrderStatus;
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  subtotal: number;
  delivery_fee: number;
  total: number;
  address_text: string;
  latitude: number | null;
  longitude: number | null;
  phone: string;
  comment: string | null;
  cancel_reason: string | null;
  accepted_at: string | null;
  delivered_at: string | null;
  created_at: string;
  updated_at: string;
  items: OrderItem[];
  status_logs: OrderStatusLog[];
}

export interface OrderStatusBrief {
  id: number;
  status: OrderStatus;
  payment_status: PaymentStatus;
  updated_at: string;
}

export interface CartItem {
  product: Product;
  quantity: number;
}
