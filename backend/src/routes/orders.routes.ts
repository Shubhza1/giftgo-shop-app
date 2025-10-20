import { Router, Request, Response } from 'express';
import { authMiddleware, AuthRequest } from '@/middleware/auth.middleware';
import { orderService } from '@/services/business/order.service';
import { logger } from '@/utils/logger';
import { OrderStatus } from '@/types/database';

const router = Router();

/**
 * POST /api/orders
 * Create new order
 */
router.post('/', authMiddleware, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { brandCode, brandName, quantity, amountPerVoucher, recipientEmail, recipientMobile } = req.body;
    const { userId } = req.user || {};

    if (!userId) {
      res.status(401).json({ success: false, error: 'Not authenticated' });
      return;
    }

    const order = await orderService.createOrder({
      userId,
      brandCode,
      brandName,
      skuCode: brandCode,
      quantity,
      amountPerVoucher,
      recipientFirstName: 'Customer',
      recipientLastName: 'Recipient',
      recipientEmail,
      recipientMobile,
    });

    res.status(201).json({ success: true, data: order });
  } catch (error) {
    logger.error('Create order error', { error: error instanceof Error ? error.message : String(error) });
    res.status(400).json({ success: false, error: error instanceof Error ? error.message : 'Failed to create order' });
  }
});

/**
 * GET /api/orders
 * Get user's orders
 */
router.get('/', authMiddleware, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { userId } = req.user || {};

    if (!userId) {
      res.status(401).json({ success: false, error: 'Not authenticated' });
      return;
    }

    const result = await orderService.getUserOrders(userId);

    res.status(200).json({ success: true, data: result.orders, total: result.total });
  } catch (error) {
    logger.error('Get orders error', { error: error instanceof Error ? error.message : String(error) });
    res.status(500).json({ success: false, error: 'Failed to fetch orders' });
  }
});

/**
 * GET /api/orders/:orderId
 * Get order by ID
 */
router.get('/:orderId', authMiddleware, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { orderId } = req.params;
    const { userId } = req.user || {};

    if (!userId) {
      res.status(401).json({ success: false, error: 'Not authenticated' });
      return;
    }

    const order = await orderService.getOrder(orderId, userId);

    res.status(200).json({ success: true, data: order });
  } catch (error) {
    logger.error('Get order error', { error: error instanceof Error ? error.message : String(error) });
    res.status(404).json({ success: false, error: 'Order not found' });
  }
});

/**
 * POST /api/orders/:orderId/cancel
 * Cancel order
 */
router.post('/:orderId/cancel', authMiddleware, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { orderId } = req.params;

    const order = await orderService.cancelOrder(orderId);

    res.status(200).json({ success: true, data: order, message: 'Order cancelled' });
  } catch (error) {
    logger.error('Cancel order error', { error: error instanceof Error ? error.message : String(error) });
    res.status(400).json({ success: false, error: error instanceof Error ? error.message : 'Failed to cancel order' });
  }
});

export default router;