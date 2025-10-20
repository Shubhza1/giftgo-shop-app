import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '@/config/env';
import { logger } from '@/utils/logger';
import { UnauthorizedError, ForbiddenError } from '@/utils/errors';
import { UserRole } from '@/types/database';

export interface AuthenticatedUser {
  userId: string;
  email: string;
  role: UserRole;
  iat: number;
  exp: number;
}

export interface AuthRequest extends Request {
  user?: AuthenticatedUser;
}

/**
 * Verify JWT token and attach user to request
 */
export function authMiddleware(req: AuthRequest, res: Response, next: NextFunction): void {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedError('Missing or invalid authorization header');
    }

    const token = authHeader.substring(7);

    const decoded = jwt.verify(token, config.jwtSecret) as AuthenticatedUser;
    req.user = decoded;

    logger.debug('JWT verified', { userId: decoded.userId, role: decoded.role });
    next();
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) {
      logger.warn('Invalid JWT', { error: error.message });
      throw new UnauthorizedError('Invalid token');
    }

    if (error instanceof jwt.TokenExpiredError) {
      logger.warn('Expired JWT', { expiredAt: error.expiredAt });
      throw new UnauthorizedError('Token expired');
    }

    next(error);
  }
}

/**
 * Require specific role(s)
 */
export function requireRole(...roles: UserRole[]) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      throw new UnauthorizedError('User not authenticated');
    }

    if (!roles.includes(req.user.role)) {
      logger.warn('Insufficient permissions', {
        userId: req.user.userId,
        userRole: req.user.role,
        requiredRoles: roles,
      });
      throw new ForbiddenError('Insufficient permissions');
    }

    next();
  };
}

/**
 * Require merchant approval
 */
export function requireMerchantApproval(req: AuthRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    throw new UnauthorizedError('User not authenticated');
  }

  if (req.user.role !== UserRole.MERCHANT) {
    throw new ForbiddenError('Only merchants can access this resource');
  }

  // In actual implementation, check merchant_sync.is_approved
  next();
}