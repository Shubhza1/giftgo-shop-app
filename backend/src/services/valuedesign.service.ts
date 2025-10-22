import axios, { AxiosInstance } from 'axios';
import CryptoJS from 'crypto-js';
import { logger } from '@/utils/logger';

// ValueDesign Configuration
const VD_CONFIG = {
    baseUrl: 'http://cards.vdwebapi.com/distributor',
    distributorId: 'VDIDSabbPe',
    apiUsername: '25F65B0D6B154A458357CF8330EC695D',
    apiPassword: 'uHMu:@=w5A7228BD6F9F4D67AEA0A013',
    secretKey: 'bff3198a087640509aeb649c2c3030a6',
    secretIv: '87ad7ed8d1284f79',
};

interface ValueDesignResponse<T = any> {
    responseCode?: number;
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
    brand_details: Array<{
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
    wallet_balance: string;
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
     * Encrypt data using AES-256 with PKCS7 Padding
     */
    private encryptAES256(data: string): string {
        try {
            const encrypted = CryptoJS.AES.encrypt(data, CryptoJS.enc.Hex.parse(VD_CONFIG.secretKey), {
                iv: CryptoJS.enc.Hex.parse(VD_CONFIG.secretIv),
                mode: CryptoJS.mode.CBC,
                padding: CryptoJS.pad.Pkcs7,
            });
            return encrypted.toString();
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            logger.error('Encryption failed:', { error: errorMessage });
            throw new Error('Failed to encrypt request data');
        }
    }

    /**
     * Decrypt response data using AES-256
     */
    private decryptAES256(encryptedData: string): string {
        try {
            const decrypted = CryptoJS.AES.decrypt(encryptedData, CryptoJS.enc.Hex.parse(VD_CONFIG.secretKey), {
                iv: CryptoJS.enc.Hex.parse(VD_CONFIG.secretIv),
                mode: CryptoJS.mode.CBC,
                padding: CryptoJS.pad.Pkcs7,
            });
            return decrypted.toString(CryptoJS.enc.Utf8);
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            logger.error('Decryption failed:', { error: errorMessage });
            throw new Error('Failed to decrypt response data');
        }
    }

    /**
 * Generate authentication token
 * Uses plain headers, NOT encrypted body
 */
    async generateToken(): Promise<string> {
        try {
            // Check if token is still valid
            if (this.token && this.tokenExpiryTime && this.tokenExpiryTime > new Date()) {
                logger.info('Using cached ValueDesign token');
                return this.token;
            }

            logger.info('Generating new ValueDesign token...', {
                url: `${VD_CONFIG.baseUrl}/api-generatetoken/`,
                distributorId: VD_CONFIG.distributorId,
            });

            const response = await axios.post<ValueDesignResponse<TokenResponse>>(
                `${VD_CONFIG.baseUrl}/api-generatetoken/`,
                { distributor_id: VD_CONFIG.distributorId },
                {
                    timeout: 30000,
                    headers: {
                        'Content-Type': 'application/json',
                        'username': VD_CONFIG.apiUsername,
                        'password': VD_CONFIG.apiPassword,
                    },
                }
            );

            logger.info('Token response received', {
                status: response.data.status,
                statusCode: response.status,
            });

            if (response.data.status !== 'SUCCESS') {
                throw new Error(`Token generation failed: ${response.data.responseMsg}`);
            }

            const token = response.data.token;
            if (!token) {
                throw new Error('No token in response');
            }

            this.token = token;
            // Parse expiry date and set 5 minutes before
            if (response.data.expiry_date) {
                const expiryDate = new Date(response.data.expiry_date);
                this.tokenExpiryTime = new Date(expiryDate.getTime() - 5 * 60 * 1000);
            } else {
                this.tokenExpiryTime = new Date(Date.now() + 23 * 60 * 60 * 1000);
            }

            logger.info('✓ ValueDesign token generated successfully', { expiryDate: response.data.expiry_date });
            return this.token as string;
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            logger.error('Failed to generate ValueDesign token:', {
                error: errorMessage,
                stack: error instanceof Error ? error.stack : undefined,
            });
            throw error;
        }
    }

    /**
     * Get available EVCs (e-vouchers) for a brand
     * Uses encrypted payload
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
                OrderId: params.orderId,
                SkuCode: params.skuCode,
                DistributorId: VD_CONFIG.distributorId,
                NoOfCard: params.noOfCard.toString(),
                Amount: params.amount,
                ReceiptNo: params.receiptNo,
                ReqId: params.reqId,
                Curr: '356', // INR
                FirstName: params.firstName || 'Customer',
                LastName: params.lastName || 'Name',
                MobileNo: params.mobileNo || '',
                Email: params.email || '',
                Address: params.address || '',
                City: params.city || '',
                State: params.state || '',
                Country: params.country || 'India',
                Pincode: params.pincode || '',
            };

            logger.debug('EVC payload prepared', payload);

            const encryptedPayload = this.encryptAES256(JSON.stringify(payload));

            const response = await this.client.post<EVCResponse>(
                '/getevc/',
                { payload: encryptedPayload },
                {
                    headers: {
                        token: token,
                    },
                }
            );

            logger.info('EVCs fetched successfully', {
                orderId: params.orderId,
                itemCount: response.data.brand_details?.[0]?.items?.length || 0,
            });

            return response.data;
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            logger.error('Failed to fetch EVCs:', { error: errorMessage });
            throw error;
        }
    }

    /**
     * Get brands (placeholder - ValueDesign may not have a dedicated endpoint)
     */
    async getBrands(): Promise<BrandData[]> {
        try {
            logger.info('Fetching brands from ValueDesign');
            // Return mock brands - ValueDesign doesn't seem to have a dedicated brands endpoint
            // In production, you might fetch this from your database instead
            return [
                { brandCode: 'SabbPe-PH', brandName: 'Pizza Hut', categoryId: 'FOOD' },
                { brandCode: 'SabbPe-DOM', brandName: 'Dominos', categoryId: 'FOOD' },
                { brandCode: 'SabbPe-AMZ', brandName: 'Amazon', categoryId: 'SHOPPING' },
            ];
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

            const response = await this.client.post<{ wallet_balance: string }>(
                '/getwalletbalance/',
                { distributor_id: VD_CONFIG.distributorId },
                {
                    headers: {
                        token: token,
                    },
                }
            );

            logger.info('Wallet balance fetched', { balance: response.data.wallet_balance });
            return response.data.wallet_balance;
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            logger.error('Failed to fetch wallet balance:', { error: errorMessage });
            throw error;
        }
    }
}

// Export singleton instance
export const valueDesignService = new ValueDesignService();
export default ValueDesignService;