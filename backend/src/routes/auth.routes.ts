import { Router, Request, Response } from 'express';
import { mockAuthService } from '@/services/mock-auth.service';
import { authMiddleware, AuthRequest } from '@/middleware/auth.middleware';
import { logger } from '@/utils/logger';

const router = Router();

/**
 * POST /api/auth/guest-login
 * Guest login without authentication - for testing
 */
router.post('/guest-login', async (req: Request, res: Response): Promise<void> => {
    try {
        const { email } = req.body;
        const result = await mockAuthService.guestLogin(email);
        res.status(200).json({
            success: true,
            message: 'Guest login successful',
            data: result,
        });
    } catch (error) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        logger.error('Guest login error', { error: errorMessage });
        res.status(400).json({
            success: false,
            error: errorMessage || 'Guest login failed',
        });
    }
});

/**
 * POST /api/auth/refresh
 * Refresh JWT token
 */
router.post('/refresh', async (req: Request, res: Response): Promise<void> => {
    try {
        const { token } = req.body;
        if (!token) {
            res.status(400).json({
                success: false,
                error: 'Token required',
            });
            return;
        }
        const newToken = mockAuthService.refreshToken(token);
        res.status(200).json({
            success: true,
            message: 'Token refreshed',
            data: {
                token: newToken,
                expiresIn: '24h',
            },
        });
    } catch (error) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        logger.error('Refresh token error', { error: errorMessage });
        res.status(401).json({
            success: false,
            error: errorMessage || 'Token refresh failed',
        });
    }
});

/**
 * GET /api/auth/me
 * Get current user info
 */
router.get('/me', authMiddleware, async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const { user } = req;
        if (!user) {
            res.status(401).json({
                success: false,
                error: 'Not authenticated',
            });
            return;
        }
        res.status(200).json({
            success: true,
            data: {
                userId: user.userId,
                email: user.email,
                userType: user.userType,
            },
        });
    } catch (error) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        logger.error('Get user error', { error: errorMessage });
        res.status(500).json({
            success: false,
            error: 'Failed to fetch user info',
        });
    }
});

export default router;