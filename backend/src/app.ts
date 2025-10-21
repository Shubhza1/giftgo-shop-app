import express, { Express, Request, Response, NextFunction } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { config } from '@/config/env';
import { testSupabaseConnection, supabase } from '@/config/supabase';
import { initializeEncryption } from '@/config/encryption';
import { registerErrorHandler } from '@/middleware/errorHandler';
import { logger } from '@/utils/logger';
import valuedesignRoutes from '@/routes/valuedesign.routes';

// Import routes
import authRoutes from '@/routes/auth.routes';
import voucherRoutes from '@/routes/vouchers.routes';
import orderRoutes from '@/routes/orders.routes';
// TODO: import paymentRoutes from '@/routes/payment.routes';
// TODO: import merchantRoutes from '@/routes/merchants.routes';
// TODO: import walletRoutes from '@/routes/wallet.routes';

export async function createApp(): Promise<Express> {
    const app = express();

    // ============================================
    // SECURITY MIDDLEWARE
    // ============================================
    app.use(helmet());

    // CORS - Only allow GCP IP
    app.use(
        cors({
            origin: (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) => {
                const allowedOrigins = [config.gcpIpWhitelist, 'http://localhost:8080'];

                if (!origin || allowedOrigins.includes(origin)) {
                    callback(null, true);
                } else {
                    callback(new Error('CORS policy violation'));
                }
            },
            credentials: true,
            methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
            allowedHeaders: ['Content-Type', 'Authorization'],
        })
    );

    // ============================================
    // BODY PARSING MIDDLEWARE (MUST BE BEFORE ROUTES)
    // ============================================

    app.use(express.json({ limit: '10mb' }));
    app.use(express.urlencoded({ limit: '10mb', extended: true }));

    // ============================================
    // REQUEST LOGGING MIDDLEWARE
    // ============================================

    app.use((req: Request, res: Response, next: NextFunction) => {
        const startTime = Date.now();

        res.on('finish', () => {
            const duration = Date.now() - startTime;
            const isError = res.statusCode >= 400;
            const logLevel = isError ? 'warn' : 'info';

            logger[logLevel as 'info' | 'warn'](`${req.method} ${req.path}`, {
                statusCode: res.statusCode,
                duration: `${duration}ms`,
                ip: req.ip,
            });
        });

        next();
    });

    // ============================================
    // HEALTH CHECK ENDPOINTS
    // ============================================

    app.get('/health', (req: Request, res: Response) => {
        res.json({
            status: 'ok',
            timestamp: new Date().toISOString(),
            uptime: process.uptime(),
        });
    });

    app.get('/health/db', async (req: Request, res: Response) => {
        try {
            const isConnected = await testSupabaseConnection();
            res.json({
                status: isConnected ? 'ok' : 'error',
                database: isConnected ? 'connected' : 'disconnected',
                timestamp: new Date().toISOString(),
            });
        } catch (error) {
            res.status(500).json({
                status: 'error',
                database: 'disconnected',
                error: error instanceof Error ? error.message : 'Unknown error',
            });
        }
    });

    // ============================================
    // API ROUTES (AFTER BODY PARSER)
    // ============================================

    app.use('/api/valuedesign', valuedesignRoutes);
    app.use('/api/auth', authRoutes);
    app.use('/api/vouchers', voucherRoutes);
    app.use('/api/orders', orderRoutes);
    // app.use('/api/payment', paymentRoutes);
    // app.use('/api/merchants', merchantRoutes);
    // app.use('/api/wallet', walletRoutes);

    // ============================================
    // ERROR HANDLING
    // ============================================

    registerErrorHandler(app);

    return app;
}

export async function startServer(): Promise<void> {
    try {
        logger.info('Starting ValueDesign + Sabbpe Backend...', {
            env: config.nodeEnv,
            port: config.port,
        });

        // ============================================
        // INITIALIZATION
        // ============================================

        // Test Supabase connection
        logger.info('Testing Supabase connection...');
        const dbConnected = await testSupabaseConnection();
        if (!dbConnected && config.nodeEnv === 'production') {
            throw new Error('Failed to connect to Supabase in production');
        }

        // Initialize encryption services
        logger.info('Initializing encryption services...');
        initializeEncryption();

        // Create Express app
        logger.info('Creating Express app...');
        const app = await createApp();

        // ============================================
        // START SERVER
        // ============================================

        const PORT = parseInt(process.env.PORT || config.port.toString(), 10);
        app.listen(PORT, '0.0.0.0', () => {
            logger.info('✓ Server started successfully', {
                port: PORT,
                env: config.nodeEnv,
                timestamp: new Date().toISOString(),
            });

            // Print API endpoints summary
            logger.info('Available endpoints:');
            logger.info('  ValueDesign: GET /api/valuedesign/brands');
            logger.info('  ValueDesign: POST /api/valuedesign/get-evcs');
            logger.info('  ValueDesign: GET /api/valuedesign/wallet-balance');
            logger.info('  Auth: POST /api/auth/guest-login');
            logger.info('  Auth: POST /api/auth/merchant-register');
            logger.info('  Auth: POST /api/auth/merchant-login');
            logger.info('  Auth: GET /api/auth/me');
            logger.info('  Vouchers: GET /api/vouchers/categories');
            logger.info('  Vouchers: GET /api/vouchers/brands');
            logger.info('  Vouchers: GET /api/vouchers/brands/:brandCode');
            logger.info('  Orders: POST /api/orders');
            logger.info('  Orders: GET /api/orders');
            logger.info('  Orders: GET /api/orders/:orderId');
            logger.info('  Orders: GET /api/orders/:orderId/items');
            logger.info('  Orders: POST /api/orders/:orderId/cancel');
            logger.info('  Health: GET /health');
            logger.info('  Health: GET /health/db');
        });
    } catch (error) {
        logger.error('Failed to start server', {
            error: error instanceof Error ? error.message : String(error),
            stack: error instanceof Error ? error.stack : undefined,
        });
        process.exit(1);
    }
}