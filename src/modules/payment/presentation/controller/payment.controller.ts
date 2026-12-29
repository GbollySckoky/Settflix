import {
  ApiPaymentResult,
  ApiPaymentError,
  sessionSchema,
  initializationSchema,
  transactionSchema,
  verificationSchema,
  statusSchema,
} from '../payment.swagger.js';
import { VerifyPaymentUseCase } from '../../application/use-cases/verify-payment.use-case.js';
import { GetTransactionsUseCase } from '../../application/use-cases/get-transactions.use-case.js';
import { GetPaymentStatusUseCase } from '../../application/use-cases/get-payment-status.use-case.js';
import { CheckoutStatusDto } from '../dto/checkout.dto.js';
import {
  HttpCode,
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ActiveMerchantGuard } from '../active-merchant.guard.js';
import { AuthGuard } from '@nestjs/passport';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiTags,
  ApiParam,
} from '@nestjs/swagger';
import { InitializePaymentUseCase } from '../../application/use-cases/initialize-payment.use-case.js';
import { CheckoutSessionService } from '../../application/use-cases/create-checkout-session.use-case.js';
import { GetPaymentUseCase } from '../../application/use-cases/get-payment.use-case.js';
import {
  CreateCheckoutDto,
  InitializeCheckoutDto,
} from '../dto/checkout.dto.js';
import { PaginationDto } from '../../../../common/presentation/dto/pagination.dto.js';
import { ApiPage } from '../../../../common/presentation/decorator/api-page.decorator.js';
import { ApiKeyGuard } from '../../../api-key/presentation/api-key.guard.js';
type AuthRequest = { user: { userId: string } };
type ApiKeyRequest = { apiKey: { createdById: string } };
@ApiTags('Payments')
@ApiParam({
  name: 'merchantId',
  type: String,
  format: 'uuid',
  description: 'Merchant that owns this checkout or transaction',
})
@ApiPaymentError(400, 'Invalid UUID or request fields')
@Controller('merchants/:merchantId/payments')
export class PaymentController {
  constructor(
    private readonly verify: VerifyPaymentUseCase,
    private readonly transactions: GetTransactionsUseCase,
    private readonly status: GetPaymentStatusUseCase,
    private readonly initialize: InitializePaymentUseCase,
    private readonly sessions: CheckoutSessionService,
    private readonly payments: GetPaymentUseCase,
  ) {}
  @Post('checkout-sessions')
  @ApiBearerAuth()
  @UseGuards(AuthGuard('jwt'), ActiveMerchantGuard)
  @ApiOperation({
    summary: 'Create a 15-minute checkout session',
    description:
      'Owners and admins set the amount and currency before the guest supplies contact details. Use a unique reference and idempotency key for each order. Guests can read the signed data, so keep secrets out of metadata.',
  })
  @ApiPaymentResult(201, 'Checkout session issued', sessionSchema)
  @ApiPaymentError(401, 'Missing or invalid merchant access token')
  @ApiPaymentError(403, 'Insufficient permissions to create checkout sessions')
  create(
    @Req() req: AuthRequest,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Body() dto: CreateCheckoutDto,
  ) {
    return this.sessions.create(req.user.userId, merchantId, dto);
  }

  @Post('api/checkout-sessions')
  @UseGuards(ApiKeyGuard)
  @ApiOperation({
    summary: 'Create a checkout session using a merchant API key',
    description:
      'Send the key in the x-api-key header. The returned guest token is valid for 15 minutes.',
  })
  createWithApiKey(
    @Req() req: ApiKeyRequest,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Body() dto: CreateCheckoutDto,
  ) {
    return this.sessions.createForApiKey(
      req.apiKey.createdById,
      merchantId,
      dto,
    );
  }
  @Post('initialize')
  @UseGuards(ActiveMerchantGuard)
  @ApiOperation({
    summary: 'Initialize a guest payment using a checkout token',
    description:
      'Provide your name, phone and email. Choose paystack, flutterwave or monnify. Use the same checkout token, email, gateway and method for a retry. A pending checkout can return the existing URL.',
  })
  @ApiPaymentResult(
    201,
    'Payment initialized or existing order returned',
    initializationSchema,
  )
  @ApiPaymentError(401, 'Invalid or expired checkout session')
  @ApiPaymentError(502, 'Could not confirm gateway response')
  @ApiPaymentError(503, 'Gateway configuration unavailable')
  @ApiPaymentError(
    409,
    'Provider unavailable, unresolved attempt or conflicting idempotency key',
  )
  initializePayment(
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Body() dto: InitializeCheckoutDto,
  ) {
    return this.initialize.initializePayment(merchantId, dto);
  }
  @Post('retry')
  @UseGuards(ActiveMerchantGuard)
  @ApiOperation({
    summary: 'Switch to an unused gateway after a verified failure',
    description:
      'Use the same checkout token, customer and payment method. Omit paymentGateway to select the next eligible provider.',
  })
  @ApiPaymentResult(201, 'New hosted checkout', initializationSchema)
  @ApiPaymentError(409, 'No safe retry available')
  retry(
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Body() dto: InitializeCheckoutDto,
  ) {
    return this.initialize.initializePayment(merchantId, dto, true);
  }
  @Post('verify')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Verify the latest attempt directly with the gateway',
    description:
      'Checks the latest attempt with the gateway. A successful response must match the stored amount, currency and reference. Check data.status before fulfilling an order.',
  })
  @ApiPaymentResult(200, 'Payment verification result', verificationSchema)
  @ApiPaymentError(401, 'Invalid or expired checkout session')
  @ApiPaymentError(404, 'Payment not found')
  @ApiPaymentError(502, 'Could not confirm gateway response')
  @ApiPaymentError(503, 'Gateway configuration unavailable')
  @ApiPaymentError(
    409,
    'Missing attempt or gateway details do not match the order',
  )
  verifyPayment(
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Body() dto: CheckoutStatusDto,
  ) {
    return this.verify.execute(merchantId, dto.checkoutToken);
  }
  @Post('status')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Read the stored payment status using a guest checkout token',
    description:
      'Reads the last saved status without contacting the gateway. Use verify after the customer returns from checkout.',
  })
  @ApiPaymentResult(200, 'Stored payment status', statusSchema)
  @ApiPaymentError(401, 'Invalid or expired checkout session')
  @ApiPaymentError(404, 'Payment not found')
  getStatus(
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Body() dto: CheckoutStatusDto,
  ) {
    return this.status.execute(merchantId, dto.checkoutToken);
  }
  @Get()
  @ApiBearerAuth()
  @UseGuards(AuthGuard('jwt'))
  @ApiOperation({
    summary: 'List merchant transactions',
    description:
      'Owners, admins and finance members can page through transactions, newest first.',
  })
  @ApiPage(transactionSchema)
  @ApiPaymentError(401, 'Missing or invalid merchant access token')
  @ApiPaymentError(403, 'Insufficient payment permissions')
  list(
    @Req() req: AuthRequest,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Query() pagination: PaginationDto,
  ) {
    return this.transactions.list(req.user.userId, merchantId, pagination);
  }
  @Get(':id')
  @ApiBearerAuth()
  @UseGuards(AuthGuard('jwt'))
  @ApiOperation({
    summary: 'Get a transaction by payment ID',
    description: 'Available to owners, admins and finance members.',
  })
  @ApiParam({
    name: 'id',
    type: String,
    format: 'uuid',
    description: 'Payment ID from the transaction list',
  })
  @ApiPaymentResult(200, 'Merchant transaction', transactionSchema)
  @ApiPaymentError(404, 'Payment not found')
  @ApiPaymentError(401, 'Missing or invalid merchant access token')
  @ApiPaymentError(403, 'Insufficient payment permissions')
  byId(
    @Req() req: AuthRequest,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.payments.byId(req.user.userId, merchantId, id);
  }
}
