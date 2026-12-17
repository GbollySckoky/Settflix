import { CustomerModule } from './modules/customer/customer.module.js';
import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { MerchantModule } from './modules/merchant/merchant.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { PrismaModule } from './infrastructure/database/prisma.module.js';

@Module({
  imports: [PrismaModule, MerchantModule, CustomerModule, AuthModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
