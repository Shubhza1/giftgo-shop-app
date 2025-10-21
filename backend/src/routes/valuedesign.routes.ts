import { Router, Response } from 'express';
import { valueDesignService } from '@/services/valuedesign.service';
import { authMiddleware, AuthRequest } from '@/middleware/auth.middleware';
import { logger } from '@/utils/logger';

const router = Router();

/**
 * GET /api/valuedesign/brands
 * Get all available brands from ValueDesign
 */
router.get('/brands', authMiddleware, async (req: AuthRequest, res: Response) => {
    try {
        const brands = await valueDesignService.getBrands();
        res.json({
            success: true,
            data: brands,
        });
    } catch (error) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        logger.error('Failed to fetch brands', {
            error: errorMessage,
        });
        res.status(500).json({
            success: false,
            error: 'Failed to fetch brands',
        });
    }
});

/**
 * GET /api/valuedesign/brands/:brandCode/stores
 * Get available stores for a specific brand
 */
router.get('/brands/:brandCode/stores', authMiddleware, async (req: AuthRequest, res: Response) => {
    try {
        const { brandCode } = req.params;

        if (!brandCode) {
            return res.status(400).json({
                success: false,
                error: 'Brand code is required',
            });
        }

        const stores = await valueDesignService.getStores(brandCode);
        res.json({
            success: true,
            data: stores,
        });
    } catch (error) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        logger.error('Failed to fetch stores', {
            error: errorMessage,
        });
        res.status(500).json({
            success: false,
            error: 'Failed to fetch stores',
        });
    }
});

/**
 * GET /api/valuedesign/brands/:brandCode/evcs
 * Get available EVCs for a brand
 * Query params: quantity (default: 1)
 */
router.get('/brands/:brandCode/evcs', authMiddleware, async (req: AuthRequest, res: Response) => {
    try {
        const { brandCode } = req.params;
        const quantity = parseInt(req.query.quantity as string) || 1;

        if (!brandCode) {
            return res.status(400).json({
                success: false,
                error: 'Brand code is required',
            });
        }

        const evcs = await valueDesignService.getEVCs(brandCode, quantity);
        res.json({
            success: true,
            data: evcs,
        });
    } catch (error) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        logger.error('Failed to fetch EVCs', {
            error: errorMessage,
        });
        res.status(500).json({
            success: false,
            error: 'Failed to fetch EVCs',
        });
    }
});

/**
 * GET /api/valuedesign/evc/:evcCode/status
 * Get status of a specific EVC
 */
router.get('/evc/:evcCode/status', authMiddleware, async (req: AuthRequest, res: Response) => {
    try {
        const { evcCode } = req.params;

        if (!evcCode) {
            return res.status(400).json({
                success: false,
                error: 'EVC code is required',
            });
        }

        const status = await valueDesignService.getEVCStatus(evcCode);
        res.json({
            success: true,
            data: status,
        });
    } catch (error) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        logger.error('Failed to fetch EVC status', {
            error: errorMessage,
        });
        res.status(500).json({
            success: false,
            error: 'Failed to fetch EVC status',
        });
    }
});

/**
 * GET /api/valuedesign/activated-evcs
 * Get all activated (delivered) EVCs
 * Query params: evcCode, brandCode, dateFrom, dateTo
 */
router.get('/activated-evcs', authMiddleware, async (req: AuthRequest, res: Response) => {
    try {
        const filters = {
            evcCode: req.query.evcCode as string,
            brandCode: req.query.brandCode as string,
            dateFrom: req.query.dateFrom as string,
            dateTo: req.query.dateTo as string,
        };

        const evcs = await valueDesignService.getActivatedEVCs(filters);
        res.json({
            success: true,
            data: evcs,
        });
    } catch (error) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        logger.error('Failed to fetch activated EVCs', {
            error: errorMessage,
        });
        res.status(500).json({
            success: false,
            error: 'Failed to fetch activated EVCs',
        });
    }
});

/**
 * POST /api/valuedesign/purchase-evc
 * Purchase/Activate an EVC
 * Body: { evcCode, brandCode, recipientEmail? }
 */
router.post('/purchase-evc', authMiddleware, async (req: AuthRequest, res: Response) => {
    try {
        const { evcCode, brandCode, recipientEmail } = req.body;

        if (!evcCode || !brandCode) {
            return res.status(400).json({
                success: false,
                error: 'EVC code and brand code are required',
            });
        }

        const result = await valueDesignService.purchaseEVC(evcCode, brandCode, recipientEmail);
        res.json({
            success: true,
            data: result,
        });
    } catch (error) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        logger.error('Failed to purchase EVC', {
            error: errorMessage,
        });
        res.status(500).json({
            success: false,
            error: 'Failed to purchase EVC',
        });
    }
});

/**
 * GET /api/valuedesign/wallet-balance
 * Get account balance/wallet status
 */
router.get('/wallet-balance', authMiddleware, async (req: AuthRequest, res: Response) => {
    try {
        const balance = await valueDesignService.getAccountBalance();
        res.json({
            success: true,
            data: balance,
        });
    } catch (error) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        logger.error('Failed to fetch wallet balance', {
            error: errorMessage,
        });
        res.status(500).json({
            success: false,
            error: 'Failed to fetch wallet balance',
        });
    }
});

export default router;