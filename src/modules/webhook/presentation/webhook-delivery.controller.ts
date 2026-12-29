import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { WebhookDeliveryService } from '../application/webhook-delivery.service.js';
type AuthRequest = { user: { userId: string } };
@ApiTags('Merchant webhook deliveries')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'))
@Controller('merchants/:merchantId/webhook-deliveries')
export class WebhookDeliveryController {
  constructor(private readonly deliveries: WebhookDeliveryService) {}
  @Get()
  @ApiOperation({ summary: 'List webhook delivery attempts' })
  list(
    @Req() req: AuthRequest,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
  ) {
    return this.deliveries.list(req.user.userId, merchantId);
  }
  @Post(':id/retry')
  @ApiOperation({ summary: 'Retry a failed webhook delivery' })
  retry(
    @Req() req: AuthRequest,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.deliveries.retry(req.user.userId, merchantId, id);
  }
}

@ApiTags('Merchant webhook events')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'))
@Controller('merchants/:merchantId/webhook-events')
export class WebhookEventController {
  constructor(private readonly deliveries: WebhookDeliveryService) {}
  @Get()
  @ApiOperation({ summary: 'List incoming and outgoing webhook events' })
  list(
    @Req() req: AuthRequest,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
  ) {
    return this.deliveries.listEvents(req.user.userId, merchantId);
  }
  @Post(':id/retry')
  @ApiOperation({
    summary: 'Retry processing a failed incoming provider event',
  })
  retry(
    @Req() req: AuthRequest,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.deliveries.retryIncoming(req.user.userId, merchantId, id);
  }
}
