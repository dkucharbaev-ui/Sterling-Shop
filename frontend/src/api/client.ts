import { Category, Order, OrderStatus, User } from '../types';

const API_BASE = '/api/v1';

export interface ProfileOverview {
  orders: number;
  stars: number;
  premium: number;
  vpn_days: number;
  invited: number;
  invite_url: string;
}

export interface RewardStatus { claimed: boolean; balance: number }

class ApiClient {
  private token: string | null = null;

  constructor() {
    this.token = sessionStorage.getItem('psycho_jwt');
  }

  setToken(token: string) {
    this.token = token;
    sessionStorage.setItem('psycho_jwt', token);
  }

  private async request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string>),
    };

    if (this.token) {
      headers['Authorization'] = `Bearer ${this.token}`;
    }

    const response = await fetch(`${API_BASE}${endpoint}`, { ...options, headers }).catch(() => {
      throw new Error('Нет связи с сервером магазина. Попробуйте позже.');
    });

    if (response.status === 401 && this.token) {
      // Token expired, clear and attempt re-auth
      this.token = null;
      sessionStorage.removeItem('psycho_jwt');
    }

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      if (typeof errorData.detail === 'string') throw new Error(errorData.detail);
      if (response.status === 401) throw new Error('Откройте магазин из Telegram и войдите заново.');
      if (response.status === 404) throw new Error('Сервер магазина не нашёл запрошенный адрес (HTTP 404).');
      if (response.status >= 500) throw new Error(`Сервер магазина временно недоступен (HTTP ${response.status}).`);
      throw new Error(`Не удалось выполнить запрос (HTTP ${response.status}).`);
    }

    return response.json().catch(() => {
      throw new Error('Сервер магазина вернул неверный ответ.');
    });
  }

  async authenticate(initData: string): Promise<{ access_token: string; user: User }> {
    const res = await this.request<{ access_token: string; user: User }>('/auth/telegram', {
      method: 'POST',
      body: JSON.stringify({ init_data: initData }),
    });
    this.setToken(res.access_token);
    return res;
  }

  async getMe(): Promise<User> {
    return this.request<User>('/auth/me');
  }

  getProfileOverview() {
    return this.request<ProfileOverview>('/auth/me/overview');
  }

  surveyStatus() {
    return this.request<RewardStatus>('/auth/me/survey');
  }

  claimSurvey(answers: { source: string; name: string; username: string }) {
    return this.request<RewardStatus>('/auth/me/survey', { method: 'POST', body: JSON.stringify(answers) });
  }

  async getCatalog(): Promise<Category[]> {
    return this.request<Category[]>('/catalog');
  }

  async calculateStars(quantity: number, currency = 'RUB'): Promise<{
    quantity: number;
    price: number;
    currency: string;
    price_per_star: number;
    ton_rate_applied: number;
  }> {
    return this.request('/catalog/stars/calculate', {
      method: 'POST',
      body: JSON.stringify({ quantity, currency }),
    });
  }

  async validateRecipient(username: string, productId?: string): Promise<{
    is_valid: boolean;
    clean_username: string;
    has_active_premium: boolean;
    error_message?: string;
  }> {
    return this.request('/catalog/recipient/validate', {
      method: 'POST',
      body: JSON.stringify({ username, product_id: productId }),
    });
  }

  async createOrder(payload: {
    product_id: string;
    quantity: number;
    recipient_username: string;
    payment_provider: 'LAVAPAY' | 'COINSO';
    currency?: string;
    is_gift?: boolean;
  }): Promise<Order> {
    return this.request<Order>('/orders', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async getMyOrders(): Promise<Order[]> {
    return this.request<Order[]>('/orders');
  }

  async checkCoinsoPayment(orderId: string): Promise<{ status: OrderStatus }> {
    return this.request(`/orders/${orderId}/payment/check`, { method: 'POST' });
  }

  async getOrderStatus(orderId: string): Promise<{ order_id: string; status: string; payment_url?: string }> {
    return this.request(`/orders/${orderId}/status`);
  }
}

export const api = new ApiClient();
