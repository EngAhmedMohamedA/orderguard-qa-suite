import { z } from 'zod';

export const OrderStatusSchema = z.enum(['pending', 'paid', 'shipped', 'cancelled']);

export const OrderItemSchema = z.object({
  productId: z.number().int().positive(),
  productName: z.string(),
  quantity: z.number().int().min(1),
  unitPrice: z.number().nonnegative(),
});

export const OrderSchema = z.object({
  id: z.number().int().positive(),
  customerId: z.number().int().positive().nullable(),
  customerEmail: z.email(),
  status: OrderStatusSchema,
  total: z.number().nonnegative(),
  createdAt: z.iso.datetime(),
  shippedAt: z.iso.datetime().optional(),
  items: z.array(OrderItemSchema).min(1),
});

export const OrderSummarySchema = OrderSchema.omit({ items: true });

export const OrderListSchema = z.object({
  orders: z.array(OrderSummarySchema),
  count: z.number().int().nonnegative(),
});

export const CreateOrderRequestSchema = z.object({
  customerId: z.number().int().positive(),
  items: z.array(z.object({ productId: z.number().int().positive(), quantity: z.number().int().min(1).max(1000) })).min(1),
});

export const CreateOrderResponseSchema = z.object({
  id: z.number().int().positive(),
  customerId: z.number().int().positive(),
  status: z.literal('pending'),
  total: z.number().nonnegative(),
  createdAt: z.iso.datetime(),
});

export const ErrorResponseSchema = z.object({
  error: z.string().min(1),
  message: z.string().min(1),
  field: z.string().optional(),
});

export const HealthSchema = z.object({
  status: z.enum(['ok', 'unavailable']),
  app: z.literal('eshop'),
  build: z.string(),
});

export const ProductSchema = z.object({
  id: z.number().int().positive(),
  name: z.string(),
  slug: z.string(),
  price: z.number().nonnegative(),
  stock: z.number().int().nonnegative(),
  inStock: z.boolean(),
  category: z.string(),
  description: z.string(),
  image: z.string(),
});

export type Order = z.infer<typeof OrderSchema>;
export type CreateOrderResponse = z.infer<typeof CreateOrderResponseSchema>;
export type ApiError = z.infer<typeof ErrorResponseSchema>;
