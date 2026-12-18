import type { MerchantProvider } from '../entities/merchant-provider.entity.js';

export abstract class MerchantProviderRepository {

    abstract connect(
        merchantId: string,
        provider: MerchantProvider['provider'],
    ): Promise<MerchantProvider>;

    abstract findById(
        merchantId: string,
        id: string,
    ): Promise<MerchantProvider | null>;

    abstract findByProvider(
        merchantId: string,
        provider: MerchantProvider['provider'],
    ): Promise<MerchantProvider | null>;

    abstract list(
        merchantId: string,
    ): Promise<MerchantProvider[]>;

    abstract listActive(
        merchantId: string,
    ): Promise<MerchantProvider[]>;

    abstract setActive(
        merchantId: string,
        id: string,
        isActive: boolean,
    ): Promise<MerchantProvider>;

    abstract setVerified(
        merchantId: string,
        id: string,
        isVerified: boolean,
    ): Promise<MerchantProvider>;
}
