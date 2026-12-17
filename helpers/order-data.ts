export type OrderLine = {
  productId: number;
  quantity: number;
};

export type CreateOrderRequest = {
  customerId: number;
  items: OrderLine[];
  /** Unique marker for this call; the documented endpoint ignores unknown fields. */
  reference: string;
  /** Unique email marker for this call; the endpoint uses the customer's stored email. */
  customerEmail: string;
};

export type OrderOverrides = Partial<CreateOrderRequest>;

function uniqueMarker(): string {
  return `orderguard-${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`;
}

/**
 * Typed order payload with sensible defaults and a fresh marker on every call.
 * addItem()/withItems() replace the default line so tests control the exact lines under test.
 */
export class OrderBuilder {
  private customerId: number;
  private items: OrderLine[];
  private itemsSet: boolean;
  private reference: string;
  private customerEmail: string;

  constructor(overrides: OrderOverrides = {}) {
    const marker = uniqueMarker();
    this.customerId = overrides.customerId ?? 1;
    this.reference = overrides.reference ?? marker;
    this.customerEmail = overrides.customerEmail ?? `${marker}@example.test`;
    this.itemsSet = overrides.items !== undefined;
    this.items = overrides.items ? overrides.items.map((item) => ({ ...item })) : [{ productId: 5, quantity: 1 }];
  }

  withCustomer(customerId: number): this {
    this.customerId = customerId;
    return this;
  }

  addItem(productId: number, quantity: number): this {
    if (!this.itemsSet) {
      this.items = [];
      this.itemsSet = true;
    }
    this.items.push({ productId, quantity });
    return this;
  }

  withItems(items: OrderLine[]): this {
    this.items = items.map((item) => ({ ...item }));
    this.itemsSet = true;
    return this;
  }

  withReference(reference: string): this {
    this.reference = reference;
    return this;
  }

  withCustomerEmail(customerEmail: string): this {
    this.customerEmail = customerEmail;
    return this;
  }

  build(overrides: OrderOverrides = {}): CreateOrderRequest {
    return {
      customerId: overrides.customerId ?? this.customerId,
      items: (overrides.items ?? this.items).map((item) => ({ ...item })),
      reference: overrides.reference ?? this.reference,
      customerEmail: overrides.customerEmail ?? this.customerEmail,
    };
  }
}

/** Typed, unique-by-default test data with an overrides parameter for the field under test. */
export function buildOrder(overrides: OrderOverrides = {}): OrderBuilder {
  return new OrderBuilder(overrides);
}
