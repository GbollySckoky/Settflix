import { Module } from '@nestjs/common';
import { PrismaModule } from '../../infrastructure/database/prisma.module.js';
import { MerchantModule } from '../merchant/merchant.module.js';
import { CustomerAccess } from './application/customer-access.js';
import { CreateCustomerUseCase } from './application/use-case/create-customer.js';
import { GetCustomerUseCase } from './application/use-case/get-customer.js';
import { UpdateCustomerUseCase } from './application/use-case/update-customer.js';
import { DeleteCustomerUseCase } from './application/use-case/delete-customer.js';
import { CustomerRepository } from './domain/repositories/customer.repository.js';
import { PrismaCustomerRepository } from './infrastructure/repositories/prisma.customer.repository.js';
import { CustomerController } from './presentation/controllers/customer.controller.js';

@Module({
  imports: [PrismaModule, MerchantModule],
  controllers: [CustomerController],
  providers: [
    CustomerAccess,
    CreateCustomerUseCase,
    GetCustomerUseCase,
    UpdateCustomerUseCase,
    DeleteCustomerUseCase,
    { provide: CustomerRepository, useClass: PrismaCustomerRepository },
  ],
})
export class CustomerModule {}
