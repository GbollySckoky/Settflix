import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiKeyService } from '../application/api-key.service.js';
import { CreateApiKeyDto } from './api-key.dto.js';

type AuthRequest = { user: { userId: string } };

@ApiTags('Merchant API keys')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'))
@Controller('merchants/:merchantId/api-keys')
export class ApiKeyController {
  constructor(private readonly keys: ApiKeyService) {}

  @Post()
  @ApiOperation({
    summary: 'Create a merchant API key. The secret is returned once.',
  })
  create(
    @Req() request: AuthRequest,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Body() dto: CreateApiKeyDto,
  ) {
    return this.keys.create(request.user.userId, merchantId, dto);
  }

  @Get()
  @ApiOperation({ summary: 'List merchant API keys without their secrets' })
  list(
    @Req() request: AuthRequest,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
  ) {
    return this.keys.list(request.user.userId, merchantId);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Revoke a merchant API key' })
  revoke(
    @Req() request: AuthRequest,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.keys.revoke(request.user.userId, merchantId, id);
  }
}
