import type { APIRequestContext, APIResponse } from '@playwright/test';

export type ApiResult<T = unknown> = {
  status: number;
  headers: Record<string, string>;
  contentType: string | null;
  text: string;
  body: T | null;
};

type CallOptions = {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  data?: unknown;
  headers?: Record<string, string>;
};

function resultOf(response: APIResponse, text: string): ApiResult {
  let body: unknown = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = null;
    }
  }
  const headers = response.headers();
  return { status: response.status(), headers, contentType: headers['content-type'] ?? null, text, body };
}

/** Thin HTTP wrapper. It returns responses only; every assertion lives in the specs. */
export class OrdersClient {
  constructor(private readonly request: APIRequestContext) {}

  async call(path: string, options: CallOptions = {}): Promise<ApiResult> {
    const response = await this.request.fetch(path, {
      method: options.method ?? 'GET',
      data: options.data,
      headers: options.headers,
    });
    return resultOf(response, await response.text());
  }

  health(): Promise<ApiResult> {
    return this.call('/health');
  }

  listProducts(search?: string): Promise<ApiResult> {
    return this.call(search === undefined ? '/api/products' : `/api/products?q=${encodeURIComponent(search)}`);
  }

  getProduct(id: number): Promise<ApiResult> {
    return this.call(`/api/products/${encodeURIComponent(String(id))}`);
  }

  createOrder(body: unknown): Promise<ApiResult> {
    return this.call('/api/orders', { method: 'POST', data: body });
  }

  createOrderRaw(rawBody: string): Promise<ApiResult> {
    return this.call('/api/orders', {
      method: 'POST',
      data: rawBody,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  getOrder(id: number | string): Promise<ApiResult> {
    return this.call(`/api/orders/${encodeURIComponent(String(id))}`);
  }

  listOrders(params: Record<string, string | number> = {}): Promise<ApiResult> {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) query.set(key, String(value));
    const suffix = query.size ? `?${query.toString()}` : '';
    return this.call(`/api/orders${suffix}`);
  }

  deleteOrder(id: number): Promise<ApiResult> {
    return this.call(`/api/orders/${encodeURIComponent(String(id))}`, { method: 'DELETE' });
  }

  addToCart(productId: number, quantity = 1): Promise<ApiResult> {
    return this.call('/api/cart', { method: 'POST', data: { productId, quantity } });
  }

  clearCart(): Promise<ApiResult> {
    return this.call('/api/cart', { method: 'DELETE' });
  }

  checkout(email: string): Promise<ApiResult> {
    return this.call('/api/checkout', { method: 'POST', data: { email } });
  }

  login(email: string, password: string): Promise<ApiResult> {
    return this.call('/api/login', { method: 'POST', data: { email, password } });
  }
}
