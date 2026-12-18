import {
  Controller,
  Post,
  Req,
  HttpCode,
  type RawBodyRequest,
} from '@nestjs/common';
import {
  ApiTags,
  ApiHeader,
  ApiBody,
  ApiOkResponse,
  ApiUnauthorizedResponse,
  ApiOperation,
} from '@nestjs/swagger';
import type { Request } from 'express';
import { PaymentGateway } from '../../payment/domain/enum/payment-gateway.js';
import { ReceiveWebhook } from '../application/receive-webhook.js';
@ApiTags('Webhooks')
@ApiOkResponse({ description: 'Notification accepted or ignored' })
@ApiUnauthorizedResponse({ description: 'Invalid provider signature' })
@Controller('webhooks')
export class WebhookController {
  constructor(private readonly receive: ReceiveWebhook) {}
  @ApiBody({ schema: { type: 'object', additionalProperties: true } })
  @Post('paystack')
  @HttpCode(200)
  @ApiOperation({ summary: 'Receive Paystack charge.success' })
  @ApiHeader({ name: 'paystack-signature', required: false })
  @ApiHeader({ name: 'x-paystack-signature', required: false })
  paystack(@Req() req: RawBodyRequest<Request>) {
    return this.receive.execute(
      PaymentGateway.PAYSTACK,
      req.headers,
      req.rawBody,
    );
  }
  @ApiBody({ schema: { type: 'object', additionalProperties: true } })
  @Post('flutterwave')
  @HttpCode(200)
  @ApiOperation({ summary: 'Receive Flutterwave charge.completed' })
  @ApiHeader({ name: 'verif-hash', required: false })
  @ApiHeader({ name: 'flutterwave-signature', required: false })
  flutterwave(@Req() req: RawBodyRequest<Request>) {
    return this.receive.execute(
      PaymentGateway.FLUTTERWAVE,
      req.headers,
      req.rawBody,
    );
  }
  @ApiBody({ schema: { type: 'object', additionalProperties: true } })
  @Post('monnify')
  @HttpCode(200)
  @ApiOperation({ summary: 'Receive Monnify SUCCESSFUL_TRANSACTION' })
  @ApiHeader({ name: 'monnify-signature', required: true })
  monnify(@Req() req: RawBodyRequest<Request>) {
    return this.receive.execute(
      PaymentGateway.MONNIFY,
      req.headers,
      req.rawBody,
    );
  }
}
