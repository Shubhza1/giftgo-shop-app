import { supabase } from '@/config/supabase';
import { valueDesignService } from '@/services/external/valuedesign.service';
import { logger } from '@/utils/logger';
import { NotFoundError, ValidationError } from '@/utils/errors';
import { VoucherOrder, VoucherItem, OrderStatus } from '@/types/database';
import { v4 as uuidv4 } from 'uuid';

export interface CreateOrderDTO {
  userId: string;
  merchantId?: string;
  brandCode: string;
  brandName: string;
  skuCode: string;
  quantity: number;
  amountPerVoucher: number;
  recipientFirstName: string;
  recipientLastName: string;
  recipientMobile: string;
  recipientEmail: string;
  recipientAddress?: string;
  recipientCity?: string;
  recipientState?: string;
  recipientPincode?: string;
}

export interface OrderDTO {
  id: string;
  orderId: string;
  brandCode: string;
  brandName: string;
  quantity: number;
  totalAmount: number;
  status: OrderStatus;
  recipient: {
    name: string;
    email: string;
    mobile: string;
  };
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
}

export class OrderService {
  /**
   * Create new order
   */
  async createOrder(data: CreateOrderDTO): Promise<OrderDTO> {
    try {
      logger.info('Creating new order', {
        brandCode: data.brandCode,
        quantity: data.quantity,
        userId: data.userId,
      });

      // Validation
      if (data.quantity <= 0) {
        throw new ValidationError('Quantity must be greater than 0');
      }

      if (data.amountPerVoucher <= 0) {
        throw new ValidationError('Amount per voucher must be greater than 0');
      }

      const totalAmount = data.quantity * data.amountPerVoucher;

      // Generate unique order ID
      const orderId = `ORD-${Date.now()}-${uuidv4().substring(0, 8).toUpperCase()}`;

      // Create order
      const { data: order, error } = await supabase
        .from('voucher_orders')
        .insert([
          {
            order_id: orderId,
            user_id: data.userId,
            merchant_id: data.merchantId,
            brand_code: data.brandCode,
            brand_name: data.brandName,
            sku_code: data.skuCode,
            quantity: data.quantity,
            amount_per_voucher: data.amountPerVoucher,
            total_amount: totalAmount,
            currency: 'INR',
            recipient_first_name: data.recipientFirstName,
            recipient_last_name: data.recipientLastName,
            recipient_mobile: data.recipientMobile,
            recipient_email: data.recipientEmail,
            recipient_address: data.recipientAddress,
            recipient_city: data.recipientCity,
            recipient_state: data.recipientState,
            recipient_pincode: data.recipientPincode,
            order_status: OrderStatus.PENDING,
          },
        ])
        .select()
        .single();

      if (error || !order) {
        throw new Error(`Failed to create order: ${error?.message}`);
      }

      logger.info('✓ Order created', { orderId, totalAmount });

      return this.mapOrderDTO(order);
    } catch (error) {
      logger.error('Failed to create order', {
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  /**
   * Get order by ID
   */
  async getOrder(orderId: string, userId?: string): Promise<OrderDTO> {
    try {
      logger.info('Fetching order', { orderId });

      let query = supabase
        .from('voucher_orders')
        .select('*')
        .eq('id', orderId);

      if (userId) {
        query = query.eq('user_id', userId);
      }

      const { data: order, error } = await query.single();

      if (error || !order) {
        throw new NotFoundError('Order');
      }

      logger.info('✓ Order fetched', { orderId });
      return this.mapOrderDTO(order);
    } catch (error) {
      logger.error('Failed to fetch order', {
        orderId,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  /**
   * Get order by order_id (unique order identifier)
   */
  async getOrderByOrderId(orderId: string, userId?: string): Promise<OrderDTO> {
    try {
      logger.info('Fetching order by order_id', { orderId });

      let query = supabase
        .from('voucher_orders')
        .select('*')
        .eq('order_id', orderId);

      if (userId) {
        query = query.eq('user_id', userId);
      }

      const { data: order, error } = await query.single();

      if (error || !order) {
        throw new NotFoundError('Order');
      }

      logger.info('✓ Order fetched by order_id', { orderId });
      return this.mapOrderDTO(order);
    } catch (error) {
      logger.error('Failed to fetch order by order_id', {
        orderId,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  /**
   * Get user's orders
   */
  async getUserOrders(userId: string, limit = 50, offset = 0): Promise<{ orders: OrderDTO[]; total: number }> {
    try {
      logger.info('Fetching user orders', { userId, limit, offset });

      // Get total count
      const { count } = await supabase
        .from('voucher_orders')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', userId);

      // Get paginated results
      const { data: orders, error } = await supabase
        .from('voucher_orders')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .range(offset, offset + limit - 1);

      if (error) {
        throw new Error(`Failed to fetch orders: ${error.message}`);
      }

      logger.info('✓ User orders fetched', { count: orders?.length || 0 });

      return {
        orders: (orders || []).map((order) => this.mapOrderDTO(order)),
        total: count || 0,
      };
    } catch (error) {
      logger.error('Failed to fetch user orders', {
        userId,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  /**
   * Update order status
   */
  async updateOrderStatus(orderId: string, status: OrderStatus, notes?: string): Promise<OrderDTO> {
    try {
      logger.info('Updating order status', { orderId, status });

      const updateData: unknown = {
        order_status: status,
        updated_at: new Date().toISOString(),
      };

      if (status === OrderStatus.COMPLETED) {
        (updateData as any).completed_at = new Date().toISOString();
      }

      const { data: order, error } = await supabase
        .from('voucher_orders')
        .update(updateData)
        .eq('id', orderId)
        .select()
        .single();

      if (error || !order) {
        throw new Error(`Failed to update order: ${error?.message}`);
      }

      logger.info('✓ Order status updated', { orderId, status });
      return this.mapOrderDTO(order);
    } catch (error) {
      logger.error('Failed to update order status', {
        orderId,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  /**
   * Add voucher items to order
   */
  async addVoucherItems(orderId: string, merchantId: string, items: Partial<VoucherItem>[]): Promise<VoucherItem[]> {
    try {
      logger.info('Adding voucher items to order', { orderId, itemCount: items.length });

      const itemsToInsert = items.map((item) => ({
        order_id: orderId,
        merchant_id: merchantId,
        card_number: item.card_number,
        card_pin: item.card_pin,
        card_status: 'active',
        balance_basic: item.balance_basic || 0,
        balance_bonus: item.balance_bonus || 0,
        balance_total: item.balance_total || item.balance_basic || 0,
        expiry_date: item.expiry_date,
        activation_url: item.activation_url,
        is_redeemed: false,
      }));

      const { data: inserted, error } = await supabase
        .from('voucher_items')
        .insert(itemsToInsert)
        .select();

      if (error) {
        throw new Error(`Failed to insert voucher items: ${error.message}`);
      }

      logger.info('✓ Voucher items added', { count: inserted?.length || 0 });
      return inserted || [];
    } catch (error) {
      logger.error('Failed to add voucher items', {
        orderId,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  /**
   * Get voucher items for order
   */
  async getVoucherItems(orderId: string): Promise<VoucherItem[]> {
    try {
      logger.info('Fetching voucher items', { orderId });

      const { data: items, error } = await supabase
        .from('voucher_items')
        .select('*')
        .eq('order_id', orderId)
        .order('created_at', { ascending: true });

      if (error) {
        throw new Error(`Failed to fetch voucher items: ${error.message}`);
      }

      logger.info('✓ Voucher items fetched', { count: items?.length || 0 });
      return items || [];
    } catch (error) {
      logger.error('Failed to fetch voucher items', {
        orderId,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  /**
   * Store ValueDesign response
   */
  async storeValueDesignResponse(
    orderId: string,
    vdRefNo: string,
    response: Record<string, unknown>
  ): Promise<void> {
    try {
      logger.info('Storing ValueDesign response', { orderId, vdRefNo });

      const { error } = await supabase
        .from('voucher_orders')
        .update({
          vd_request_ref_no: vdRefNo,
          vd_response: response,
          updated_at: new Date().toISOString(),
        })
        .eq('id', orderId);

      if (error) {
        throw new Error(`Failed to store response: ${error.message}`);
      }

      logger.info('✓ ValueDesign response stored');
    } catch (error) {
      logger.error('Failed to store ValueDesign response', {
        orderId,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  /**
   * Cancel order
   */
  async cancelOrder(orderId: string, reason?: string): Promise<OrderDTO> {
    try {
      logger.info('Cancelling order', { orderId, reason });

      const { data: order, error: fetchError } = await supabase
        .from('voucher_orders')
        .select('order_status')
        .eq('id', orderId)
        .single();

      if (fetchError || !order) {
        throw new NotFoundError('Order');
      }

      // Can only cancel pending or processing orders
      if (![OrderStatus.PENDING, OrderStatus.PROCESSING].includes(order.order_status)) {
        throw new ValidationError(`Cannot cancel order in ${order.order_status} status`);
      }

      return this.updateOrderStatus(orderId, OrderStatus.FAILED, reason);
    } catch (error) {
      logger.error('Failed to cancel order', {
        orderId,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  /**
   * Map VoucherOrder to OrderDTO
   */
  private mapOrderDTO(order: VoucherOrder): OrderDTO {
    return {
      id: order.id,
      orderId: order.order_id,
      brandCode: order.brand_code,
      brandName: order.brand_name,
      quantity: order.quantity,
      totalAmount: order.total_amount,
      status: order.order_status as OrderStatus,
      recipient: {
        name: `${order.recipient_first_name} ${order.recipient_last_name}`,
        email: order.recipient_email,
        mobile: order.recipient_mobile,
      },
      createdAt: order.created_at,
      updatedAt: order.updated_at,
      completedAt: order.completed_at,
    };
  }
}

export const orderService = new OrderService();