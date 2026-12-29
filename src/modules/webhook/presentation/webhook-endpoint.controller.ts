import {
  Controller,
  Post,
  Get,
  Delete,
  Body,
  Param,
  ParseUUIDPipe,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { WebhookEndpointService } from '../application/webhook-endpoint.service.js';
import { CreateWebhookEndpointDto } from './webhook-endpoint.dto.js';
type AuthRequest = { user: { userId: string } };
@ApiTags('Merchant webhook endpoints')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'))
@Controller('merchants/:merchantId/webhook-endpoints')
export class WebhookEndpointController {
  constructor(private readonly endpoints: WebhookEndpointService) {}
  @Post()
  @ApiOperation({
    summary:
      'Create an outgoing webhook endpoint; signing secret is returned once',
  })
  create(
    @Req() req: AuthRequest,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Body() dto: CreateWebhookEndpointDto,
  ) {
    return this.endpoints.create(req.user.userId, merchantId, dto);
  }
  @Get()
  @ApiOperation({ summary: 'List outgoing webhook endpoints' })
  list(
    @Req() req: AuthRequest,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
  ) {
    return this.endpoints.list(req.user.userId, merchantId);
  }
  @Delete(':id')
  @ApiOperation({ summary: 'Disable an outgoing webhook endpoint' })
  disable(
    @Req() req: AuthRequest,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.endpoints.disable(req.user.userId, merchantId, id);
  }
}
