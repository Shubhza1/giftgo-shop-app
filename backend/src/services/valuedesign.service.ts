import axios, { AxiosInstance } from 'axios';
import { createCipheriv, createDecipheriv } from 'crypto';
import { logger } from '@/utils/logger';
import { supabase } from '@/config/supabase';

// ValueDesign Configuration
const VD_CONFIG = {
    baseUrl: process.env.VD_API_BASE_URL || 'http://cards.vdwebapi.com/distributor',
    distributorId: process.env.VD_DISTRIBUTOR_ID || 'VDIDSabbPe',
    apiUsername: process.env.VD_API_USERNAME || '25F65B0D6B154A458357CF8330EC695D',
    apiPassword: process.env.VD_API_PASSWORD || 'uHMu:@=w5A7228BD6F9F4D67AEA0A013',
    secretKey: process.env.VD_SECRET_KEY || 'bff3198a087640509aeb649c2c3030a6',
    secretIv: process.env.VD_SECRET_IV || '87ad7ed8d1284f79',
};

interface ValueDesignResponse<T = any> {
    responseCode?: number | string;
    responseMsg?: string;
    status?: string;
    statuscode?: number;
    statusmessage?: string;
    data?: T;
    [key: string]: any;
}

interface TokenResponse {
    token: string;
    expiry_date: string;
}

interface BrandData {
    brandCode: string;
    brandName: string;
    brandImage?: string;
    categoryId?: string;
    categoryName?: string;
}

interface EVCResponse {
    resultCode?: string | number;
    getMarketingMessage?: string;
    order_id?: string;
    request_ref_no?: string;
    data?: string;
    brand_details?: Array<{
        product_name: string;
        voucher_name: string;
        items: Array<{
            getCardNo: string;
            getCardPin: string;
            getCardStatus: string;
            getExpiryDate: string;
            balanceBasic: string;
            balanceBonus: string;
            balanceTotal: string;
        }>;
    }>;
    wallet_balance?: string;
    [key: string]: any;
}

class ValueDesignService {
    private client: AxiosInstance;
    private token: string | null = null;
    private tokenExpiryTime: Date | null = null;

    constructor() {
        this.client = axios.create({
            baseURL: VD_CONFIG.baseUrl,
            timeout: 30000,
            headers: {
                'Content-Type': 'application/json',
            },
        });

        // Add response interceptor for error handling
        this.client.interceptors.response.use(
            (response) => response,
            (error) => {
                const errorMessage = error instanceof Error ? error.message : String(error);
                logger.error('ValueDesign API Error:', {
                    status: error.response?.status,
                    data: error.response?.data,
                    message: errorMessage,
                });
                throw error;
            }
        );
    }

    /**
 * Encrypt data using AES-256-CBC
 */
    private encrypt(data: string): string {
        const key = Buffer.from(VD_CONFIG.secretKey, 'utf8');  // UTF-8, not hex!
        const iv = Buffer.from(VD_CONFIG.secretIv, 'utf8');    // UTF-8, not hex!

        const cipher = createCipheriv('aes-256-cbc', key, iv);
        let encrypted = cipher.update(data, 'utf8', 'base64');
        encrypted += cipher.final('base64');
        return encrypted;
    }

    /**
     * Decrypt data using AES-256-CBC
     */
    private decrypt(encryptedData: string): string {
        const key = Buffer.from(VD_CONFIG.secretKey, 'utf8');  // UTF-8, not hex!
        const iv = Buffer.from(VD_CONFIG.secretIv, 'utf8');    // UTF-8, not hex!

        const decipher = createDecipheriv('aes-256-cbc', key, iv);
        let decrypted = decipher.update(encryptedData, 'base64', 'utf8');
        decrypted += decipher.final('utf8');
        return decrypted;
    }

    /**
     * Load token from database
     */
    private async loadTokenFromDatabase(): Promise<{ token: string; expiry: Date } | null> {
        try {
            const { data, error } = await supabase
                .from('valuedesign_token_cache')
                .select('token, expiry_date')
                .order('created_at', { ascending: false })
                .limit(1)
                .single();

            if (error || !data) {
                logger.debug('No cached token in database');
                return null;
            }

            const expiryDate = new Date(data.expiry_date);
            const now = new Date();

            // Check if token is still valid (with 5 min safety buffer)
            const safeExpiryTime = new Date(expiryDate.getTime() - 5 * 60 * 1000);

            if (safeExpiryTime <= now) {
                logger.info('Cached token in database has expired', {
                    expiry: expiryDate.toISOString(),
                    now: now.toISOString(),
                });
                return null;
            }

            logger.info('✓ Loaded valid token from database', {
                expiry: expiryDate.toISOString(),
                remainingDays: Math.floor((safeExpiryTime.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)),
            });

            return {
                token: data.token,
                expiry: safeExpiryTime,
            };
        } catch (error) {
            logger.error('Failed to load token from database:', {
                error: error instanceof Error ? error.message : String(error),
            });
            return null;
        }
    }

    /**
     * Save token to database
     */
    private async saveTokenToDatabase(token: string, encryptedToken: string, expiryDate: string): Promise<void> {
        try {
            const { error } = await supabase.from('valuedesign_token_cache').insert({
                token: token,
                encrypted_token: encryptedToken,
                expiry_date: expiryDate,
            });

            if (error) {
                logger.error('Failed to save token to database:', { error: error.message });
            } else {
                logger.info('✓ Token saved to database', { expiry: expiryDate });
            }
        } catch (error) {
            logger.error('Failed to save token to database:', {
                error: error instanceof Error ? error.message : String(error),
            });
        }
    }

    /**
     * Generate authentication token
     * Token comes encrypted in response and must be decrypted
     * Now persists to database to survive server restarts
     */
    async generateToken(): Promise<string> {
        try {
            // 1. Check in-memory cache first (fastest)
            if (this.token && this.tokenExpiryTime && this.tokenExpiryTime > new Date()) {
                logger.debug('Using in-memory cached ValueDesign token');
                return this.token;
            }

            // 2. Check database cache (survives restarts)
            const cachedToken = await this.loadTokenFromDatabase();
            if (cachedToken) {
                // Load into memory cache
                this.token = cachedToken.token;
                this.tokenExpiryTime = cachedToken.expiry;
                logger.info('✓ Using database-cached ValueDesign token');
                return this.token;
            }

            // 3. Generate new token from ValueDesign API
            logger.info('Generating new ValueDesign token...', {
                url: `${VD_CONFIG.baseUrl}/api-generatetoken/`,
                distributorId: VD_CONFIG.distributorId,
            });

            const response = await axios.post(
                `${VD_CONFIG.baseUrl}/api-generatetoken/`,
                { distributor_id: VD_CONFIG.distributorId },
                {
                    timeout: 30000,
                    headers: {
                        'Content-Type': 'application/json',
                        username: VD_CONFIG.apiUsername,
                        password: VD_CONFIG.apiPassword,
                    },
                    validateStatus: () => true,
                }
            );

            logger.info('Token generation response:', {
                status: response.status,
                responseCode: response.data.responseCode,
                responseMsg: response.data.responseMsg,
                hasToken: !!response.data.token,
            });

            if (response.data.status !== 'SUCCESS') {
                throw new Error(`Token generation failed: ${response.data.responseMsg}`);
            }

            const encryptedToken = response.data.token;
            if (!encryptedToken) {
                throw new Error('No token in response');
            }

            // Decrypt the token
            const decryptedToken = this.decrypt(encryptedToken);

            logger.info('✓ Token decrypted successfully', {
                encryptedLength: encryptedToken.length,
                decryptedLength: decryptedToken.length,
                expiryDate: response.data.expiry_date,
            });

            // Cache in memory
            this.token = decryptedToken;

            // Calculate expiry with 5-minute safety buffer
            if (response.data.expiry_date) {
                const expiryDate = new Date(response.data.expiry_date);
                this.tokenExpiryTime = new Date(expiryDate.getTime() - 5 * 60 * 1000);
            } else {
                this.tokenExpiryTime = new Date(Date.now() + 23 * 60 * 60 * 1000);
            }

            // Save to database for persistence
            await this.saveTokenToDatabase(decryptedToken, encryptedToken, response.data.expiry_date);

            logger.info('✓ ValueDesign token generated and cached successfully', {
                expiryDate: response.data.expiry_date,
                cacheExpiryDate: this.tokenExpiryTime.toISOString(),
            });

            return this.token as string;
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            logger.error('Failed to generate ValueDesign token:', { error: errorMessage });
            throw error;
        }
    }

    /**
     * Get available EVCs (e-vouchers) for a brand
     * Response data is encrypted and must be decrypted
     */
    async getEVCs(params: {
        orderId: string;
        skuCode: string;
        noOfCard: number;
        amount: string;
        receiptNo: string;
        reqId: string;
        firstName?: string;
        lastName?: string;
        mobileNo?: string;
        email?: string;
        address?: string;
        city?: string;
        state?: string;
        country?: string;
        pincode?: string;
    }): Promise<EVCResponse> {
        try {
            logger.info('Fetching EVCs from ValueDesign', { orderId: params.orderId });

            const token = await this.generateToken();

            const payload = {
                order_id: params.orderId,
                sku_code: params.skuCode,
                distributor_id: VD_CONFIG.distributorId,
                no_of_card: params.noOfCard.toString(),
                amount: params.amount,
                receiptNo: params.receiptNo,
                reqId: params.reqId,
                curr: '356',
                firstname: params.firstName || 'Customer',
                lastname: params.lastName || 'Name',
                mobile_no: params.mobileNo || '',
                email: params.email || '',
                address: params.address || '',
                city: params.city || '',
                state: params.state || '',
                country: params.country || 'India',
                pincode: params.pincode || '',
            };

            logger.debug('EVC payload prepared', payload);

            const encryptedPayload = this.encrypt(JSON.stringify(payload));

            const response = await this.client.post<EVCResponse>(
                '/getevc/',
                { payload: encryptedPayload },
                {
                    headers: {
                        token: token,
                    },
                }
            );

            logger.info('EVC response received:', {
                resultCode: response.data.resultCode,
                message: response.data.getMarketingMessage,
                orderId: response.data.order_id,
                hasData: !!response.data.data,
            });

            // Check for errors
            if (response.data.resultCode !== '0' && response.data.resultCode !== 0) {
                logger.error('ValueDesign EVC error:', response.data);
                return response.data;
            }

            // If encrypted data exists, decrypt it
            if (response.data.data) {
                try {
                    const decryptedData = this.decrypt(response.data.data);
                    const parsedData = JSON.parse(decryptedData);

                    logger.info('✓ EVC data decrypted successfully', {
                        orderId: params.orderId,
                        itemCount: parsedData.brand_details?.[0]?.items?.length || 0,
                    });

                    return {
                        ...response.data,
                        ...parsedData,
                    };
                } catch (decryptError) {
                    logger.error('Failed to decrypt EVC data:', { error: String(decryptError) });
                    return response.data;
                }
            }

            return response.data;
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            logger.error('Failed to fetch EVCs:', { error: errorMessage });
            throw error;
        }
    }

    /**
     * Get brands
     * Response data is encrypted and must be decrypted
     */
    async getBrands(brandCode: string = ''): Promise<any[]> {
        try {
            logger.info('Fetching brands from ValueDesign', { brandCode });

            const token = await this.generateToken();

            const response = await this.client.post<any>(
                '/api-getbrand/',
                { BrandCode: brandCode || '' },
                {
                    headers: {
                        token: token,
                    },
                }
            );

            logger.info('Brand response received:', {
                status: response.data.status,
                hasData: !!response.data.data,
            });

            // Decrypt if data exists
            if (response.data.data) {
                try {
                    const decryptedData = this.decrypt(response.data.data);
                    const parsedData = JSON.parse(decryptedData);

                    logger.info('✓ Brand data decrypted successfully', {
                        brandCount: Array.isArray(parsedData) ? parsedData.length : 0,
                    });
                    return parsedData;
                } catch (decryptError) {
                    logger.error('Failed to decrypt brand data:', { error: String(decryptError) });
                    return [];
                }
            }

            return [];
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            logger.error('Failed to fetch brands:', { error: errorMessage });
            throw error;
        }
    }

    /**
     * Get account wallet balance
     */
    async getWalletBalance(): Promise<string> {
        try {
            logger.info('Fetching wallet balance');
            const token = await this.generateToken();

            const response = await this.client.post<any>(
                '/getwalletbalance/',
                { distributor_id: VD_CONFIG.distributorId },
                {
                    headers: {
                        token: token,
                    },
                }
            );

            logger.info('Wallet balance response received:', {
                status: response.data.status,
                hasWalletData: !!response.data.walletdetails,
            });

            if (response.data.walletdetails) {
                const balance = response.data.walletdetails.balance || response.data.walletdetails.wallet_balance;
                logger.info('✓ Wallet balance fetched', { balance });
                return balance;
            }

            return response.data.wallet_balance || '0';
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            logger.error('Failed to fetch wallet balance:', { error: errorMessage });
            throw error;
        }
    }

    /**
     * Get EVC Status
     */
    async getEVCStatus(orderId: string, requestRefNo: string): Promise<any> {
        try {
            logger.info('Fetching EVC status', { orderId, requestRefNo });
            const token = await this.generateToken();

            const response = await this.client.post<any>(
                '/getevcstatus/',
                {
                    order_id: orderId,
                    request_ref_no: requestRefNo,
                },
                {
                    headers: {
                        token: token,
                    },
                }
            );

            logger.info('✓ EVC status fetched');
            return response.data;
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            logger.error('Failed to fetch EVC status:', { error: errorMessage });
            throw error;
        }
    }

    /**
     * Get Activated EVC
     * Response data is encrypted
     */
    async getActivatedEVC(orderId: string, requestRefNo: string): Promise<any> {
        try {
            logger.info('Fetching activated EVC', { orderId, requestRefNo });
            const token = await this.generateToken();

            const response = await this.client.post<any>(
                '/getactivatedevc/',
                {
                    order_id: orderId,
                    request_ref_no: requestRefNo,
                },
                {
                    headers: {
                        token: token,
                    },
                }
            );

            logger.info('Activated EVC response received');

            // Decrypt if data exists
            if (response.data.data) {
                try {
                    const decryptedData = this.decrypt(response.data.data);
                    const parsedData = JSON.parse(decryptedData);

                    logger.info('✓ Activated EVC data decrypted successfully');
                    return {
                        ...response.data,
                        ...parsedData,
                    };
                } catch (decryptError) {
                    logger.error('Failed to decrypt activated EVC data:', { error: String(decryptError) });
                    return response.data;
                }
            }

            return response.data;
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            logger.error('Failed to fetch activated EVC:', { error: errorMessage });
            throw error;
        }
    }

    /**
     * Get stores for a brand
     */
    async getStores(brandCode: string): Promise<any> {
        try {
            logger.info('Fetching stores for brand', { brandCode });
            const token = await this.generateToken();

            const response = await this.client.post<any>(
                '/api-getstore/',
                { BrandCode: brandCode },
                {
                    headers: {
                        token: token,
                    },
                }
            );

            logger.info('Store response received');

            // Decrypt if data exists
            if (response.data.data) {
                try {
                    const decryptedData = this.decrypt(response.data.data);
                    const parsedData = JSON.parse(decryptedData);

                    logger.info('✓ Store data decrypted successfully');
                    return parsedData;
                } catch (decryptError) {
                    logger.error('Failed to decrypt store data:', { error: String(decryptError) });
                    return response.data;
                }
            }

            return response.data;
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            logger.error('Failed to fetch stores:', { error: errorMessage });
            throw error;
        }
    }
}

// Export singleton instance
export const valueDesignService = new ValueDesignService();
export default ValueDesignService;