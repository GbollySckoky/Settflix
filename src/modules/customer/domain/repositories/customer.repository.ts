import type { Page } from '../../../../common/pagination.js';
import type {
  CreateCustomer,
  CustomerFilters,
  CustomerKey,
  FindCustomer,
  GetCustomer,
  UpdateCustomer,
} from '../entities/customer.entity.js';

export abstract class CustomerRepository {
  abstract create(
    data: CreateCustomer,
  ): Promise<Pick<GetCustomer, 'email' | 'firstName'>>;
  abstract getCustomer(key: CustomerKey): Promise<GetCustomer | null>;
  abstract findByEmail(data: FindCustomer): Promise<GetCustomer | null>;
  abstract getCustomers(
    merchantId: string,
    filters?: CustomerFilters,
  ): Promise<Page<GetCustomer>>;
  abstract updateCustomer(
    key: CustomerKey,
    changes: UpdateCustomer,
  ): Promise<GetCustomer>;
  abstract deleteCustomer(key: CustomerKey): Promise<void>;
}
