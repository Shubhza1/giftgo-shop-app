import axios, { AxiosInstance } from 'axios';
import { getValueDesignCryptoService } from '@/config/encryption';
import { config } from '@/config/env';
import { logger } from '@/utils/logger';
import { ValueDesignTransaction } from '@/types/database';
import { supabase } from '@/config/supabase';

interface ValueDesignDecryptedResponse {
  responseCode: number;
  responseMsg: string;
  token?: string;
  expiry_date?: string | number;
  brands?: Array<{
    BrandCode: string;
    BrandName: string;
    Discount: string;
    Brandtype: string;
    minPrice: number;
    maxPrice: number;
    DenominationList: string;
    Category: string;
    Description: string;
    StockAvailable: number;
    Images?: unknown;
    TnC?: unknown;
  }>;
  evc?: Array<{
    getCardNo: string;
    getCardPin: string;
    getCardStatus: string;
    getExpiryDate: string;
    balanceBasic: string;
    balanceBonus: string;
    balanceTotal: string;
  }>;
  stores?: Array<unknown>;
}

interface VDBrandResponse {
  BrandCode: string;
  BrandName: string;
  Discount: string;
  Brandtype: string;
  minPrice: number;
  maxPrice: number;
  DenominationList: string;
  Category: string;
  Description: string;
  StockAvailable: number;
}

interface VDEVCResponse {
  getCardNo: string;
  getCardPin: string;
  getCardStatus: string;
  getExpiryDate: string;
  balanceBasic: string;
  balanceBonus: string;
  balanceTotal: string;
}

export class ValueDesignService {
  private axiosInstance: AxiosInstance;
  private token: string | null = null;
  private tokenExpiry: Date | null = null;
  private cryptoService: any = null;

  constructor() {
    this.axiosInstance = axios.create({
      baseURL: config.vdApiBaseUrl,
      timeout: 30000,
      headers: {
        'Content-Type': 'application/json',
      },
    });
  }

  /**
   * Lazy initialize crypto service
   */
  private ensureCryptoService(): any {
    if (!this.cryptoService) {
      this.cryptoService = getValueDesignCryptoService();
    }
    return this.cryptoService;
  }

  /**
   * Generate or refresh token from ValueDesign
   */
  async getToken(): Promise<string> {
    if (this.token && this.tokenExpiry && new Date() < this.tokenExpiry) {
      logger.debug('Using cached ValueDesign token');
      return this.token;
    }

    try {
      logger.info('Generating new ValueDesign token');

      const requestData = {
        distributor_id: config.vdDistributorId,
        password: config.vdApiPassword,
      };

      const encryptedPayload = this.ensureCryptoService().createEncryptedPayload(
        'api-generatetoken',
        requestData,
        config.vdDistributorId,
        config.vdApiUsername,
        config.vdApiPassword
      );

      const response = await this.axiosInstance.post('/api-generatetoken/', {
        encrypted_data: encryptedPayload,
      });

      const decrypted = this.ensureCryptoService().decryptResponse(response.data.encrypted_response) as ValueDesignDecryptedResponse;

      if (decrypted.responseCode !== 200) {
        throw new Error(`Token generation failed: ${decrypted.responseMsg}`);
      }

      if (!decrypted.token) {
        throw new Error('No token in response');
      }

      this.token = decrypted.token;
      const expiryDate = new Date(decrypted.expiry_date as string);
      this.tokenExpiry = new Date(expiryDate.getTime() - 5 * 60000);

      logger.info('✓ ValueDesign token generated', {
        expiresAt: this.tokenExpiry.toISOString(),
      });

      return this.token;
    } catch (error) {
      logger.error('Failed to generate ValueDesign token', {
        error: error instanceof Error ? error.message : String(error),
      });
      this.token = null;
      this.tokenExpiry = null;
      throw error;
    }
  }

  /**
   * Get all available brands from ValueDesign
   */
  async getBrands(): Promise<VDBrandResponse[]> {
    try {
      logger.info('Fetching brands from ValueDesign');
      const token = await this.getToken();

      const requestData = {
        token,
      };

      const encryptedPayload = this.ensureCryptoService().createEncryptedPayload(
        'api-getbrand',
        requestData,
        config.vdDistributorId,
        config.vdApiUsername,
        config.vdApiPassword
      );

      const response = await this.axiosInstance.get('/api-getbrand/', {
        params: { encrypted_data: encryptedPayload },
      });

      const decrypted = this.ensureCryptoService().decryptResponse(response.data.encrypted_response) as ValueDesignDecryptedResponse;

      if (decrypted.responseCode !== 200) {
        throw new Error(`Failed to fetch brands: ${decrypted.responseMsg}`);
      }

      const brands = decrypted.brands || [];
      logger.info('✓ Brands fetched', { count: brands.length });

      return brands;
    } catch (error) {
      logger.error('Failed to fetch brands from ValueDesign', {
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  /**
   * Get E-Voucher Cards (EVCs) for a specific brand
   */
  async getEVCs(brandCode: string, quantity: number): Promise<VDEVCResponse[]> {
    try {
      logger.info('Fetching EVCs from ValueDesign', { brandCode, quantity });

      if (!brandCode || quantity <= 0) {
        throw new Error('Invalid brandCode or quantity');
      }

      const token = await this.getToken();

      const requestData = {
        token,
        brand_code: brandCode,
        quantity,
      };

      const encryptedPayload = this.ensureCryptoService().createEncryptedPayload(
        'getevc',
        requestData,
        config.vdDistributorId,
        config.vdApiUsername,
        config.vdApiPassword
      );

      const response = await this.axiosInstance.get('/getevc/', {
        params: { encrypted_data: encryptedPayload },
      });

      const decrypted = this.ensureCryptoService().decryptResponse(response.data.encrypted_response) as ValueDesignDecryptedResponse;

      if (decrypted.responseCode !== 200) {
        throw new Error(`Failed to fetch EVCs: ${decrypted.responseMsg}`);
      }

      const evcs = decrypted.evc || [];
      logger.info('✓ EVCs fetched', { count: evcs.length, brandCode });

      return evcs;
    } catch (error) {
      logger.error('Failed to fetch EVCs from ValueDesign', {
        error: error instanceof Error ? error.message : String(error),
        brandCode,
        quantity,
      });
      throw error;
    }
  }

  /**
   * Get store locations for a brand
   */
  async getStores(brandCode: string): Promise<unknown[]> {
    try {
      logger.info('Fetching stores from ValueDesign', { brandCode });
      const token = await this.getToken();

      const requestData = {
        token,
        brand_code: brandCode,
      };

      const encryptedPayload = this.ensureCryptoService().createEncryptedPayload(
        'api-getstore',
        requestData,
        config.vdDistributorId,
        config.vdApiUsername,
        config.vdApiPassword
      );

      const response = await this.axiosInstance.get('/api-getstore/', {
        params: { encrypted_data: encryptedPayload },
      });

      const decrypted = this.ensureCryptoService().decryptResponse(response.data.encrypted_response) as ValueDesignDecryptedResponse;

      if (decrypted.responseCode !== 200) {
        throw new Error(`Failed to fetch stores: ${decrypted.responseMsg}`);
      }

      const stores = decrypted.stores || [];
      logger.info('✓ Stores fetched', { count: stores.length, brandCode });

      return stores;
    } catch (error) {
      logger.error('Failed to fetch stores from ValueDesign', {
        error: error instanceof Error ? error.message : String(error),
        brandCode,
      });
      throw error;
    }
  }

  /**
   * Log API transaction to database for audit trail
   */
  private async logTransaction(txn: Omit<ValueDesignTransaction, 'id' | 'created_at'>): Promise<void> {
    try {
      const { error } = await supabase.from('valuedesign_transactions').insert([txn]);

      if (error) {
        logger.warn('Failed to log ValueDesign transaction', { error: error.message });
      }
    } catch (error) {
      logger.warn('Failed to log ValueDesign transaction', {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
}

let valueDesignServiceInstance: ValueDesignService | null = null;

export function getValueDesignService(): ValueDesignService {
  if (!valueDesignServiceInstance) {
    valueDesignServiceInstance = new ValueDesignService();
  }
  return valueDesignServiceInstance;
}

export const valueDesignService = new Proxy({} as ValueDesignService, {
  get: (target, prop) => {
    return getValueDesignService()[prop as keyof ValueDesignService];
  },
});