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
    encryptionAlgo: 'AES-256-PKCS5Padding',
};

interface ValueDesignResponse<T = any> {
    statuscode: number;
    statusmessage: string;
    data?: T;
}

interface TokenResponse {
    token: string;
    expiryTime: string;
}

interface BrandData {
    brandCode: string;
    brandName: string;
    brandImage?: string;
    categoryId?: string;
    categoryName?: string;
}

interface StoreData {
    storeCode: string;
    storeName: string;
    storeAddress?: string;
    city?: string;
    state?: string;
    pincode?: string;
}

interface EVCData {
    evcCode: string;
    evcSerialNo: string;
    faceValue: number;
    actualPrice: number;
    brandCode: string;
    brandName: string;
    status: string;
    activatedDate?: string;
}

interface EVCStatusResponse {
    evcCode: string;
    status: string;
    activatedDate?: string;
    expiryDate?: string;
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
                logger.error('ValueDesign API Error:', {
                    status: error.response?.status,
                    data: error.response?.data,
                    message: error.message,
                });
                throw error;
            }
        );
    }

    /**
     * Encrypt data using AES-256 with PKCS5 Padding
     */
    private encryptAES256(data: string): string {
        try {
            const encrypted = CryptoJS.AES.encrypt(data, CryptoJS.enc.Utf8.parse(VD_CONFIG.secretKey), {
                iv: CryptoJS.enc.Utf8.parse(VD_CONFIG.secretIv),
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
            const decrypted = CryptoJS.AES.decrypt(encryptedData, CryptoJS.enc.Utf8.parse(VD_CONFIG.secretKey), {
                iv: CryptoJS.enc.Utf8.parse(VD_CONFIG.secretIv),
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
     */
    async generateToken(): Promise<string> {
        try {
            // Check if token is still valid
            if (this.token && this.tokenExpiryTime && this.tokenExpiryTime > new Date()) {
                logger.info('Using cached ValueDesign token');
                return this.token;
            }

            logger.info('Generating new ValueDesign token...');

            const requestData = {
                distributor_id: VD_CONFIG.distributorId,
                api_username: VD_CONFIG.apiUsername,
                api_password: VD_CONFIG.apiPassword,
            };

            logger.debug('Request data:', requestData);

            const encryptedData = this.encryptAES256(JSON.stringify(requestData));
            logger.debug('Encrypted data prepared');

            const response = await this.client.post<ValueDesignResponse<TokenResponse>>(
                '/api-generatetoken/',
                { data: encryptedData }
            );

            logger.info('Token response received', { statuscode: response.data.statuscode });

            if (response.data.statuscode !== 0) {
                throw new Error(`Token generation failed: ${response.data.statusmessage}`);
            }

            const tokenData = response.data.data;
            if (!tokenData) {
                throw new Error('No token data in response');
            }

            this.token = tokenData.token;
            // Set expiry time (usually 24 hours, subtract 5 minutes for safety)
            this.tokenExpiryTime = new Date(Date.now() + 23 * 60 * 60 * 1000);

            logger.info('ValueDesign token generated successfully');
            return this.token;
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            logger.error('Failed to generate ValueDesign token:', {
                error: errorMessage,
                stack: error instanceof Error ? error.stack : undefined
            });
            throw error;
        }
    }

    /**
     * Make authenticated request to ValueDesign API
     */
    private async makeAuthenticatedRequest<T>(
        endpoint: string,
        method: 'GET' | 'POST' = 'GET',
        data?: any
    ): Promise<T> {
        try {
            const token = await this.generateToken();

            const requestConfig: any = {
                headers: {
                    Authorization: `Bearer ${token}`,
                },
            };

            let response;

            if (method === 'POST' && data) {
                const encryptedData = this.encryptAES256(JSON.stringify(data));
                response = await this.client.post<ValueDesignResponse<T>>(endpoint, { data: encryptedData }, requestConfig);
            } else {
                response = await this.client.get<ValueDesignResponse<T>>(endpoint, requestConfig);
            }

            if (response.data.statuscode !== 0) {
                throw new Error(`API Error: ${response.data.statusmessage}`);
            }

            return response.data.data as T;
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            logger.error(`ValueDesign API call failed for ${endpoint}:`, {
                error: errorMessage,
                endpoint,
            });
            throw error;
        }
    }

    /**
     * Get all brands
     */
    async getBrands(): Promise<BrandData[]> {
        try {
            logger.info('Fetching brands from ValueDesign');
            const brands = await this.makeAuthenticatedRequest<BrandData[]>('/api-getbrand/');
            return brands || [];
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            logger.error('Failed to fetch brands:', { error: errorMessage });
            throw error;
        }
    }

    /**
     * Get stores for a specific brand
     */
    async getStores(brandCode: string): Promise<StoreData[]> {
        try {
            logger.info(`Fetching stores for brand: ${brandCode}`);
            const stores = await this.makeAuthenticatedRequest<StoreData[]>(
                '/api-getstore/',
                'POST',
                { brand_code: brandCode }
            );
            return stores || [];
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            logger.error(`Failed to fetch stores for brand ${brandCode}:`, { error: errorMessage });
            throw error;
        }
    }

    /**
     * Get available EVCs (e-vouchers) for a brand
     */
    async getEVCs(brandCode: string, quantity: number = 1): Promise<EVCData[]> {
        try {
            logger.info(`Fetching ${quantity} EVCs for brand: ${brandCode}`);
            const evcs = await this.makeAuthenticatedRequest<EVCData[]>(
                '/getevc/',
                'POST',
                {
                    brand_code: brandCode,
                    qty: quantity,
                }
            );
            return evcs || [];
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            logger.error(`Failed to fetch EVCs for brand ${brandCode}:`, { error: errorMessage });
            throw error;
        }
    }

    /**
     * Get status of a specific EVC
     */
    async getEVCStatus(evcCode: string): Promise<EVCStatusResponse> {
        try {
            logger.info(`Fetching status for EVC: ${evcCode}`);
            const status = await this.makeAuthenticatedRequest<EVCStatusResponse>(
                '/getevcstatus/',
                'POST',
                { evc_code: evcCode }
            );
            return status || { evcCode, status: 'unknown' };
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            logger.error(`Failed to fetch EVC status for ${evcCode}:`, { error: errorMessage });
            throw error;
        }
    }

    /**
     * Get all activated (delivered) EVCs with optional filters
     */
    async getActivatedEVCs(filters?: {
        evcCode?: string;
        brandCode?: string;
        dateFrom?: string;
        dateTo?: string;
    }): Promise<EVCData[]> {
        try {
            logger.info('Fetching activated EVCs', { filters });

            const requestData: any = {};
            if (filters?.evcCode) requestData.evc_code = filters.evcCode;
            if (filters?.brandCode) requestData.brand_code = filters.brandCode;
            if (filters?.dateFrom) requestData.date_from = filters.dateFrom;
            if (filters?.dateTo) requestData.date_to = filters.dateTo;

            const evcs = await this.makeAuthenticatedRequest<EVCData[]>(
                '/getactivatedevc/',
                'POST',
                requestData
            );
            return evcs || [];
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            logger.error('Failed to fetch activated EVCs:', { error: errorMessage });
            throw error;
        }
    }

    /**
     * Purchase/Activate an EVC
     */
    async purchaseEVC(evcCode: string, brandCode: string, recipientEmail?: string): Promise<EVCData> {
        try {
            logger.info(`Purchasing EVC: ${evcCode} for brand: ${brandCode}`);

            const requestData: any = {
                evc_code: evcCode,
                brand_code: brandCode,
            };

            if (recipientEmail) {
                requestData.recipient_email = recipientEmail;
            }

            const result = await this.makeAuthenticatedRequest<EVCData>(
                '/getevc/',
                'POST',
                requestData
            );

            logger.info(`EVC purchased successfully: ${evcCode}`);
            return result;
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            logger.error(`Failed to purchase EVC ${evcCode}:`, { error: errorMessage });
            throw error;
        }
    }

    /**
     * Get account balance/wallet status
     */
    async getAccountBalance(): Promise<{ balance: number; currency: string }> {
        try {
            logger.info('Fetching account balance');
            const balance = await this.makeAuthenticatedRequest<{ balance: number; currency: string }>(
                '/api-accountbalance/',
                'GET'
            );
            return balance || { balance: 0, currency: 'INR' };
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            logger.error('Failed to fetch account balance:', { error: errorMessage });
            throw error;
        }
    }
}

// Export singleton instance
export const valueDesignService = new ValueDesignService();
export default ValueDesignService;