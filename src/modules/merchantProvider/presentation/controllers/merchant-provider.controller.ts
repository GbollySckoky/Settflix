import {
  Patch,
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiTags, ApiOperation } from '@nestjs/swagger';
type AuthRequest = { user: { userId: string } };

import { MerchantProviderService } from '../../application/merchant-provider.service.js';
import {
  RegisterProviderDto,
  ProviderStatusDto,
} from '../dto/merchant-provider.dto.js';
@ApiTags('Merchant providers')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'))
@Controller('merchants/:merchantId/providers')
export class MerchantProviderController {
  constructor(private readonly providers: MerchantProviderService) {}
  @Get()
  @ApiOperation({ summary: 'List registered gateways' })
  list(
    @Req() req: AuthRequest,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
  ) {
    return this.providers.list(req.user.userId, merchantId);
  }
  @Post()
  @ApiOperation({ summary: 'Register an inactive gateway as owner' })
  register(
    @Req() req: AuthRequest,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Body() dto: RegisterProviderDto,
  ) {
    return this.providers.register(req.user.userId, merchantId, dto.provider);
  }
  @Patch(':id')
  @ApiOperation({ summary: 'Enable or disable a gateway as owner' })
  setActive(
    @Req() req: AuthRequest,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ProviderStatusDto,
  ) {
    return this.providers.setActive(
      req.user.userId,
      merchantId,
      id,
      dto.isActive,
    );
  }
}
