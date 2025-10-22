import { Router, Response } from 'express';
import { valueDesignService } from '@/services/valuedesign.service';
import { authMiddleware, AuthRequest } from '@/middleware/auth.middleware';
import { logger } from '@/utils/logger';

const router = Router();

/**
 * GET /api/valuedesign/brands
 * Get all available brands from ValueDesign
 */
router.get('/brands', authMiddleware, async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const brands = await valueDesignService.getBrands();
        res.json({
            success: true,
            data: brands,
        });
    } catch (error) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        logger.error('Failed to fetch brands', { error: errorMessage });
        res.status(500).json({
            success: false,
            error: 'Failed to fetch brands',
        });
    }
});

/**
 * POST /api/valuedesign/get-evcs
 * Purchase/get EVCs (e-vouchers)
 */
router.post('/get-evcs', authMiddleware, async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const {
            orderId,
            skuCode,
            noOfCard,
            amount,
            receiptNo,
            reqId,
            firstName,
            lastName,
            mobileNo,
            email,
            address,
            city,
            state,
            country,
            pincode,
        } = req.body;

        if (!orderId || !skuCode || noOfCard === undefined || !amount || !receiptNo) {
            res.status(400).json({
                success: false,
                error: 'Missing required mandatory fields: orderId, skuCode, noOfCard, amount, receiptNo',
            });
            return;
        }

        logger.info('Getting EVCs', { orderId, skuCode, noOfCard });

        const result = await valueDesignService.getEVCs({
            orderId,
            skuCode,
            noOfCard: Number(noOfCard),
            amount: String(amount),
            receiptNo,
            reqId: reqId || `REQ-${orderId}`,
            firstName,
            lastName,
            mobileNo,
            email,
            address,
            city,
            state,
            country,
            pincode,
        });

        res.json({
            success: true,
            data: result,
        });
    } catch (error) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        logger.error('Failed to fetch EVCs', { error: errorMessage });
        res.status(500).json({
            success: false,
            error: errorMessage || 'Failed to fetch EVCs',
        });
    }
});

/**
 * GET /api/valuedesign/wallet-balance
 * Get account wallet balance
 */
router.get('/wallet-balance', authMiddleware, async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const balance = await valueDesignService.getWalletBalance();
        res.json({
            success: true,
            data: {
                balance,
                currency: 'INR',
            },
        });
    } catch (error) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        logger.error('Failed to fetch wallet balance', { error: errorMessage });
        res.status(500).json({
            success: false,
            error: 'Failed to fetch wallet balance',
        });
    }
});

/**
 * GET /api/valuedesign/test-token
 * Test token generation
 */
router.get('/test-token', authMiddleware, async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        logger.info('Testing token generation...');
        const token = await valueDesignService.generateToken();

        if (token) {
            logger.info('Token generated successfully');
            res.json({
                success: true,
                token: token.substring(0, 50) + '...',
                fullToken: token,
                message: 'Token generated successfully',
            });
        } else {
            res.status(500).json({
                success: false,
                error: 'Token is null or empty',
            });
        }
    } catch (error) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        logger.error('Token generation test failed', { error: errorMessage });
        res.status(500).json({
            success: false,
            error: errorMessage,
        });
    }
});

/**
 * POST /api/valuedesign/debug-token
 * Debug token generation - raw API call to ValueDesign
 */
router.post('/debug-token', authMiddleware, async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const axios = require('axios');

        logger.info('Debug: Starting raw token generation call');

        const response = await axios.post(
            'http://cards.vdwebapi.com/distributor/api-generatetoken/',
            { distributor_id: 'VDIDSabbPe' },
            {
                timeout: 30000,
                headers: {
                    'Content-Type': 'application/json',
                    'username': '25F65B0D6B154A458357CF8330EC695D',
                    'password': 'uHMu:@=w5A7228BD6F9F4D67AEA0A013',
                },
                validateStatus: () => true,
            }
        );

        const debugResponse: Record<string, unknown> = {
            httpStatus: response.status,
            httpStatusText: response.statusText,
            responseData: response.data as Record<string, unknown>,
        };

        logger.info('Debug: Raw token response', debugResponse);

        res.json({
            success: true,
            debug: debugResponse,
        });
    } catch (error) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        logger.error('Debug token error', { error: errorMessage });
        res.status(500).json({
            success: false,
            error: errorMessage,
        });
    }
});
/**
 * GET /api/valuedesign/check-outbound-ip
 * Check actual outbound IP from Cloud Run
 */
router.get('/check-outbound-ip', authMiddleware, async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const axios = require('axios');

        const response = await axios.get('https://api.ipify.org?format=json', {
            timeout: 5000,
        });

        const outboundIp = response.data.ip;

        logger.info('Outbound IP from Cloud Run', { outboundIp });

        res.json({
            success: true,
            outboundIp: outboundIp,
            expectedIp: '34.93.176.245',
            matches: outboundIp === '34.93.176.245',
        });
    } catch (error) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        logger.error('Failed to check outbound IP', { error: errorMessage });
        res.status(500).json({
            success: false,
            error: errorMessage,
        });
    }
});
export default router;