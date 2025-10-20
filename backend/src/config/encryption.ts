import { AESEncryptionService } from '@/services/encryption/aes.service';
import { ValueDesignCryptoService } from '@/services/encryption/valuedesign.crypto';
import { config } from '@/config/env';
import { logger } from '@/utils/logger';

let aesService: AESEncryptionService | null = null;
let valueDesignCrypto: ValueDesignCryptoService | null = null;

/**
 * Initialize encryption services
 */
export function initializeEncryption(): void {
  try {
    aesService = new AESEncryptionService({
      secretKey: config.vdSecretKey,
      secretIv: config.vdSecretIv,
    });

    valueDesignCrypto = new ValueDesignCryptoService(aesService);

    logger.info('✓ Encryption services initialized');
  } catch (error) {
    logger.error('Failed to initialize encryption services', {
      error: error instanceof Error ? error.message : String(error),
    });
    throw error;
  }
}

/**
 * Get AES encryption service
 */
export function getAESService(): AESEncryptionService {
  if (!aesService) {
    throw new Error('Encryption services not initialized. Call initializeEncryption() first.');
  }
  return aesService;
}

/**
 * Get ValueDesign crypto service
 */
export function getValueDesignCryptoService(): ValueDesignCryptoService {
  if (!valueDesignCrypto) {
    throw new Error('Encryption services not initialized. Call initializeEncryption() first.');
  }
  return valueDesignCrypto;
}