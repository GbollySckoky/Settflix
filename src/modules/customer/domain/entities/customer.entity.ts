import type { Pagination } from '../../../../common/pagination.js';
import type { CustomerInterface } from '../interface/customer.interface.js';

export type CreateCustomer = Omit<
  CustomerInterface,
  'id' | 'createdAt' | 'updatedAt'
>;
export type GetCustomer = CustomerInterface;
export type FindCustomer = Pick<CustomerInterface, 'email' | 'merchantId'>;
export type CustomerKey = Pick<CustomerInterface, 'id' | 'merchantId'>;
export type UpdateCustomer = Partial<
  Pick<CustomerInterface, 'email' | 'firstName' | 'lastName' | 'phone'>
>;
export type CustomerFilters = Pagination &
  Partial<Pick<CustomerInterface, 'email' | 'phone'>> & {
    search?: string;
    createdFrom?: Date;
    createdTo?: Date;
  };
