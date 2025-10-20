import { Router, Response } from 'express';
import { authMiddleware, AuthRequest, requireRole } from '@/middleware/auth.middleware';
import { merchantService } from '@/services/business/merchant.service';
import { supabase } from '@/config/supabase';
import { logger } from '@/utils/logger';
import { UserRole } from '@/types/database';

const router = Router();

async function getMerchantIdFromUserId(userId: string): Promise<string> {
  const { data: merchantProfile, error } = await supabase
    .from('merchant_profiles')
    .select('id')
    .eq('user_id', userId)
    .single();

  if (error || !merchantProfile) {
    throw new Error('Merchant profile not found');
  }

  return merchantProfile.id;
}

router.get('/dashboard', authMiddleware, requireRole(UserRole.MERCHANT), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { userId } = req.user || {};

    if (!userId) {
      res.status(401).json({ success: false, error: 'Not authenticated' });
      return;
    }

    const merchantId = await getMerchantIdFromUserId(userId);
    const dashboard = await merchantService.getDashboard(merchantId);

    res.status(200).json({
      success: true,
      data: dashboard,
    });
  } catch (error) {
    logger.error('Get merchant dashboard route error', {
      error: error instanceof Error ? error.message : String(error),
    });
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to fetch dashboard',
    });
  }
});

router.post('/kyc', authMiddleware, requireRole(UserRole.MERCHANT), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { videoKycFilePath, selfieFilePath, latitude, longitude } = req.body;
    const { userId } = req.user || {};

    if (!userId) {
      res.status(401).json({ success: false, error: 'Not authenticated' });
      return;
    }

    if (!videoKycFilePath && !selfieFilePath) {
      res.status(400).json({
        success: false,
        error: 'At least one of videoKycFilePath or selfieFilePath is required',
      });
      return;
    }

    const merchantId = await getMerchantIdFromUserId(userId);

    await merchantService.submitKYC({
      merchantId,
      videoKycFilePath,
      selfieFilePath,
      latitude,
      longitude,
    });

    res.status(200).json({
      success: true,
      message: 'KYC submitted successfully',
    });
  } catch (error) {
    logger.error('Submit KYC route error', {
      error: error instanceof Error ? error.message : String(error),
    });
    res.status(400).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to submit KYC',
    });
  }
});

router.post('/documents', authMiddleware, requireRole(UserRole.MERCHANT), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { documentType, fileName, filePath, mimeType, fileSize } = req.body;
    const { userId } = req.user || {};

    if (!userId) {
      res.status(401).json({ success: false, error: 'Not authenticated' });
      return;
    }

    if (!documentType || !fileName || !filePath) {
      res.status(400).json({
        success: false,
        error: 'Missing required fields: documentType, fileName, filePath',
      });
      return;
    }

    const merchantId = await getMerchantIdFromUserId(userId);

    await merchantService.uploadDocument({
      merchantId,
      documentType: documentType as 'pan' | 'gst' | 'aadhar' | 'business_license' | 'bank_statement',
      fileName,
      filePath,
      mimeType,
      fileSize,
    });

    res.status(201).json({
      success: true,
      message: 'Document uploaded successfully',
    });
  } catch (error) {
    logger.error('Upload document route error', {
      error: error instanceof Error ? error.message : String(error),
    });
    res.status(400).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to upload document',
    });
  }
});

router.get('/kyc-status', authMiddleware, requireRole(UserRole.MERCHANT), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { userId } = req.user || {};

    if (!userId) {
      res.status(401).json({ success: false, error: 'Not authenticated' });
      return;
    }

    const merchantId = await getMerchantIdFromUserId(userId);
    const kycStatus = await merchantService.getKYCStatus(merchantId);

    res.status(200).json({
      success: true,
      data: kycStatus || { message: 'No KYC submitted yet' },
    });
  } catch (error) {
    logger.error('Get KYC status route error', {
      error: error instanceof Error ? error.message : String(error),
    });
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to fetch KYC status',
    });
  }
});

router.get('/documents', authMiddleware, requireRole(UserRole.MERCHANT), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { userId } = req.user || {};

    if (!userId) {
      res.status(401).json({ success: false, error: 'Not authenticated' });
      return;
    }

    const merchantId = await getMerchantIdFromUserId(userId);
    const documents = await merchantService.getDocuments(merchantId);

    res.status(200).json({
      success: true,
      data: documents,
      count: documents.length,
    });
  } catch (error) {
    logger.error('Get documents route error', {
      error: error instanceof Error ? error.message : String(error),
    });
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to fetch documents',
    });
  }
});

router.post('/sabbpe-onboard', authMiddleware, requireRole(UserRole.MERCHANT), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { userId } = req.user || {};

    if (!userId) {
      res.status(401).json({ success: false, error: 'Not authenticated' });
      return;
    }

    const merchantId = await getMerchantIdFromUserId(userId);
    const result = await merchantService.onboardWithSabbpe(merchantId);

    res.status(200).json({
      success: true,
      message: 'Merchant onboarded with Sabbpe',
      data: result,
    });
  } catch (error) {
    logger.error('Sabbpe onboard route error', {
      error: error instanceof Error ? error.message : String(error),
    });
    res.status(400).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to onboard with Sabbpe',
    });
  }
});

router.get(
  '/admin/pending-approvals',
  authMiddleware,
  requireRole(UserRole.ADMIN),
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const { limit = '50', offset = '0' } = req.query;

      const result = await merchantService.getPendingApprovals(
        parseInt(limit as string),
        parseInt(offset as string)
      );

      res.status(200).json({
        success: true,
        data: result.merchants,
        pagination: {
          limit: parseInt(limit as string),
          offset: parseInt(offset as string),
          total: result.total,
        },
      });
    } catch (error) {
      logger.error('Get pending approvals route error', {
        error: error instanceof Error ? error.message : String(error),
      });
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch pending approvals',
      });
    }
  }
);

router.patch(
  '/admin/:merchantId/approve',
  authMiddleware,
  requireRole(UserRole.ADMIN),
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const { merchantId } = req.params;
      const { approvalStatus, rejectionReason, riskLevel } = req.body;
      const { userId } = req.user || {};

      if (!userId) {
        res.status(401).json({ success: false, error: 'Not authenticated' });
        return;
      }

      if (!approvalStatus || !['approved', 'rejected'].includes(approvalStatus)) {
        res.status(400).json({
          success: false,
          error: 'Invalid approvalStatus. Must be "approved" or "rejected"',
        });
        return;
      }

      if (approvalStatus === 'rejected' && !rejectionReason) {
        res.status(400).json({
          success: false,
          error: 'rejectionReason is required when rejecting',
        });
        return;
      }

      await merchantService.approveMerchant(
        {
          merchantId,
          approvalStatus,
          rejectionReason,
          riskLevel,
        },
        userId
      );

      res.status(200).json({
        success: true,
        message: `Merchant ${approvalStatus} successfully`,
      });
    } catch (error) {
      logger.error('Approve merchant route error', {
        error: error instanceof Error ? error.message : String(error),
      });
      res.status(400).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to process approval',
      });
    }
  }
);

router.patch(
  '/admin/documents/:documentId/verify',
  authMiddleware,
  requireRole(UserRole.ADMIN),
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const { documentId } = req.params;
      const { status, rejectionReason } = req.body;
      const { userId } = req.user || {};

      if (!userId) {
        res.status(401).json({ success: false, error: 'Not authenticated' });
        return;
      }

      if (!status || !['verified', 'rejected'].includes(status)) {
        res.status(400).json({
          success: false,
          error: 'Invalid status. Must be "verified" or "rejected"',
        });
        return;
      }

      await merchantService.verifyDocument(documentId, userId, status as 'verified' | 'rejected', rejectionReason);

      res.status(200).json({
        success: true,
        message: `Document ${status} successfully`,
      });
    } catch (error) {
      logger.error('Verify document route error', {
        error: error instanceof Error ? error.message : String(error),
      });
      res.status(400).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to verify document',
      });
    }
  }
);

router.get(
  '/admin/:merchantId',
  authMiddleware,
  requireRole(UserRole.ADMIN),
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const { merchantId } = req.params;

      const merchant = await merchantService.getMerchantProfile(merchantId);

      res.status(200).json({
        success: true,
        data: merchant,
      });
    } catch (error) {
      logger.error('Get merchant details route error', {
        error: error instanceof Error ? error.message : String(error),
      });
      res.status(404).json({
        success: false,
        error: error instanceof Error ? error.message : 'Merchant not found',
      });
    }
  }
);

router.get(
  '/admin/:merchantId/kyc',
  authMiddleware,
  requireRole(UserRole.ADMIN),
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const { merchantId } = req.params;

      const kyc = await merchantService.getKYCStatus(merchantId);
      const documents = await merchantService.getDocuments(merchantId);

      res.status(200).json({
        success: true,
        data: {
          kyc,
          documents,
        },
      });
    } catch (error) {
      logger.error('Get merchant KYC route error', {
        error: error instanceof Error ? error.message : String(error),
      });
      res.status(404).json({
        success: false,
        error: error instanceof Error ? error.message : 'KYC not found',
      });
    }
  }
);

export default router;