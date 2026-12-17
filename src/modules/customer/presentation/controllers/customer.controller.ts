import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import {
  ApiBearerAuth,
  ApiNoContentResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { ApiPage } from '../../../../common/presentation/decorator/api-page.decorator.js';
import { CreateCustomerUseCase } from '../../application/use-case/create-customer.js';
import { GetCustomerUseCase } from '../../application/use-case/get-customer.js';
import { UpdateCustomerUseCase } from '../../application/use-case/update-customer.js';
import { DeleteCustomerUseCase } from '../../application/use-case/delete-customer.js';
import {
  CustomerDto,
  CustomerEmailDto,
  CustomerFiltersDto,
  UpdateCustomerDto,
} from '../dto/customer.dto.js';

type AuthRequest = { user: { userId: string } };

@ApiTags('Customers')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'))
@Controller('merchants/:merchantId/customers')
export class CustomerController {
  constructor(
    private readonly createCustomer: CreateCustomerUseCase,
    private readonly getCustomer: GetCustomerUseCase,
    private readonly updateCustomer: UpdateCustomerUseCase,
    private readonly deleteCustomer: DeleteCustomerUseCase,
  ) {}

  @Post()
  @ApiOperation({ summary: 'Create a customer as an owner or admin' })
  create(
    @Req() req: AuthRequest,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Body() dto: CustomerDto,
  ) {
    return this.createCustomer.execute(req.user.userId, merchantId, dto);
  }

  @Get()
  @ApiOperation({ summary: 'List and search customers for this merchant' })
  @ApiPage({
    type: 'object',
    properties: {
      id: { type: 'string', format: 'uuid' },
      merchantId: { type: 'string', format: 'uuid' },
      firstName: { type: 'string' },
      lastName: { type: 'string' },
      email: { type: 'string', format: 'email' },
      phone: { type: 'string' },
      createdAt: { type: 'string', format: 'date-time' },
      updatedAt: { type: 'string', format: 'date-time' },
    },
  })
  list(
    @Req() req: AuthRequest,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Query() query: CustomerFiltersDto,
  ) {
    const { createdFrom, createdTo, ...filters } = query;
    return this.getCustomer.list(req.user.userId, merchantId, {
      ...filters,
      createdFrom: createdFrom ? new Date(createdFrom) : undefined,
      createdTo: createdTo ? new Date(createdTo) : undefined,
    });
  }

  @Get('by-email')
  byEmail(
    @Req() req: AuthRequest,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Query() query: CustomerEmailDto,
  ) {
    return this.getCustomer.byEmail(req.user.userId, {
      merchantId,
      email: query.email,
    });
  }

  @Get(':customerId')
  get(
    @Req() req: AuthRequest,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Param('customerId', ParseUUIDPipe) id: string,
  ) {
    return this.getCustomer.execute(req.user.userId, { merchantId, id });
  }

  @Patch(':customerId')
  @ApiOperation({ summary: 'Edit customer details as an owner or admin' })
  update(
    @Req() req: AuthRequest,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Param('customerId', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCustomerDto,
  ) {
    return this.updateCustomer.execute(
      req.user.userId,
      { merchantId, id },
      dto,
    );
  }

  @Delete(':customerId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse({ description: 'Customer deleted' })
  @ApiOperation({
    summary: 'Delete a customer without payment history as the merchant owner',
  })
  remove(
    @Req() req: AuthRequest,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Param('customerId', ParseUUIDPipe) id: string,
  ) {
    return this.deleteCustomer.execute(req.user.userId, { merchantId, id });
  }
}
