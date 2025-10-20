import { Router, Request, Response } from 'express';
import { authService, MerchantRegisterRequest } from '@/services/auth.service';
import { authMiddleware, AuthRequest } from '@/middleware/auth.middleware';
import { logger } from '@/utils/logger';

const router = Router();

router.post('/guest-login', async (_req: Request, res: Response): Promise<void> => {
  try {
    const { email } = _req.body;
    const result = await authService.guestLogin(email);
    res.status(200).json({ success: true, message: 'Guest login successful', data: result });
  } catch (error) {
    logger.error('Guest login error', { error: error instanceof Error ? error.message : String(error) });
    res.status(400).json({ success: false, error: error instanceof Error ? error.message : 'Guest login failed' });
  }
});

router.post('/merchant-register', async (req: Request, res: Response): Promise<void> => {
  try {
    const { email, password, fullName, mobileNumber, businessName, panNumber, aadhaarNumber, gstNumber } = req.body;
    const result = await authService.merchantRegister({
      email,
      password,
      fullName,
      mobileNumber,
      businessName,
      panNumber,
      aadhaarNumber,
      gstNumber,
    } as MerchantRegisterRequest);
    res.status(201).json({ success: true, data: result });
  } catch (error) {
    logger.error('Merchant register error', { error: error instanceof Error ? error.message : String(error) });
    res.status(400).json({ success: false, error: error instanceof Error ? error.message : 'Registration failed' });
  }
});

router.post('/merchant-login', async (req: Request, res: Response): Promise<void> => {
  try {
    const { email, password } = req.body;
    const result = await authService.merchantLogin(email, password);
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    logger.error('Merchant login error', { error: error instanceof Error ? error.message : String(error) });
    res.status(401).json({ success: false, error: error instanceof Error ? error.message : 'Login failed' });
  }
});

router.post('/customer-login', async (req: Request, res: Response): Promise<void> => {
  try {
    const { email, password } = req.body;
    const result = await authService.customerLogin(email, password);
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    logger.error('Customer login error', { error: error instanceof Error ? error.message : String(error) });
    res.status(401).json({ success: false, error: error instanceof Error ? error.message : 'Login failed' });
  }
});

router.post('/logout', authMiddleware, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { userId } = req.user || {};
    if (!userId) {
      res.status(401).json({ success: false, error: 'Not authenticated' });
      return;
    }
    await authService.logout(userId);
    res.status(200).json({ success: true, message: 'Logged out successfully' });
  } catch (error) {
    logger.error('Logout error', { error: error instanceof Error ? error.message : String(error) });
    res.status(500).json({ success: false, error: 'Logout failed' });
  }
});

router.post('/refresh', async (req: Request, res: Response): Promise<void> => {
  try {
    const { token } = req.body;
    if (!token) {
      res.status(400).json({ success: false, error: 'Token required' });
      return;
    }
    const newToken = authService.refreshToken(token);
    res.status(200).json({ success: true, message: 'Token refreshed', data: { token: newToken, expiresIn: '24h' } });
  } catch (error) {
    logger.error('Refresh token error', { error: error instanceof Error ? error.message : String(error) });
    res.status(401).json({ success: false, error: error instanceof Error ? error.message : 'Token refresh failed' });
  }
});

router.get('/me', authMiddleware, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { user } = req;
    if (!user) {
      res.status(401).json({ success: false, error: 'Not authenticated' });
      return;
    }
    res.status(200).json({
      success: true,
      data: { userId: user.userId, email: user.email, role: user.role, iat: new Date(user.iat * 1000), exp: new Date(user.exp * 1000) },
    });
  } catch (error) {
    logger.error('Get user error', { error: error instanceof Error ? error.message : String(error) });
    res.status(500).json({ success: false, error: 'Failed to fetch user info' });
  }
});

export default router;