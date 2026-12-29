import {
  Query,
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

import { ApiPage } from '../../../../common/presentation/decorator/api-page.decorator.js';
import { PaginationDto } from '../../../../common/presentation/dto/pagination.dto.js';
import { LedgerService } from '../../application/ledger.service.js';
import {
  CreateAccountDto,
  EntryFiltersDto,
  PostJournalDto,
} from '../dto/ledger.dto.js';
@ApiTags('Ledger')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'))
@Controller('merchants/:merchantId/ledger')
export class LedgerController {
  constructor(private readonly ledger: LedgerService) {}
  @Post('accounts')
  @ApiOperation({ summary: 'Create a ledger account as owner' })
  createAccount(
    @Req() req: AuthRequest,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Body() dto: CreateAccountDto,
  ) {
    return this.ledger.createAccount(req.user.userId, merchantId, dto);
  }
  @Post('journals')
  @ApiOperation({
    summary: 'Post an idempotent, balanced ledger journal as owner',
  })
  postJournal(
    @Req() req: AuthRequest,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Body() dto: PostJournalDto,
  ) {
    return this.ledger.postJournal(req.user.userId, merchantId, dto);
  }
  @Get('accounts')
  @ApiOperation({
    summary: 'List ledger accounts for owners and finance members',
  })
  @ApiPage({
    type: 'object',
    properties: {
      id: { type: 'string' },
      merchantId: { type: 'string' },
      name: { type: 'string' },
      code: { type: 'string' },
      type: { type: 'string' },
      currency: { type: 'string' },
      createdAt: { type: 'string', format: 'date-time' },
    },
  })
  accounts(
    @Req() req: AuthRequest,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Query() filters: PaginationDto,
  ) {
    return this.ledger.accounts(req.user.userId, merchantId, filters);
  }
  @Get('journals')
  @ApiOperation({
    summary: 'List ledger journals for owners and finance members',
  })
  @ApiPage({
    type: 'object',
    properties: {
      id: { type: 'string' },
      merchantId: { type: 'string' },
      reference: { type: 'string' },
      description: { type: 'string' },
      type: { type: 'string' },
      currency: { type: 'string' },
      createdAt: { type: 'string', format: 'date-time' },
    },
  })
  journals(
    @Req() req: AuthRequest,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Query() filters: PaginationDto,
  ) {
    return this.ledger.journals(req.user.userId, merchantId, filters);
  }
  @Get('entries')
  @ApiOperation({
    summary: 'List ledger entries for owners and finance members',
  })
  @ApiPage({
    type: 'object',
    properties: {
      id: { type: 'string' },
      merchantId: { type: 'string' },
      journalEntryId: { type: 'string' },
      ledgerAccountId: { type: 'string' },
      amount: { type: 'string' },
      direction: { type: 'string' },
      createdAt: { type: 'string', format: 'date-time' },
    },
  })
  entries(
    @Req() req: AuthRequest,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Query() filters: EntryFiltersDto,
  ) {
    return this.ledger.entries(req.user.userId, merchantId, filters);
  }
}
