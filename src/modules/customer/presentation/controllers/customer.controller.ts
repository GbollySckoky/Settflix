import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiPage } from '../../../../common/presentation/decorator/api-page.decorator.js';
import { GetCustomerUseCase } from '../../application/use-case/get-customer.js';
import { CustomerEmailDto, CustomerFiltersDto } from '../dto/customer.dto.js';

type AuthRequest = { user: { userId: string } };

@ApiTags('Customers')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'))
@Controller('merchants/:merchantId/customers')
export class CustomerController {
  constructor(private readonly getCustomer: GetCustomerUseCase) {}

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
}
