import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { MerchantModule } from './modules/merchant/merchant.module.js';

@Module({
  imports: [MerchantModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
