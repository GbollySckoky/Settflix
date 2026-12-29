import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RoutingRuleService } from '../application/routing-rule.service.js';
import {
  CreateRoutingRuleDto,
  UpdateRoutingRuleDto,
} from './routing-rule.dto.js';

type AuthRequest = { user: { userId: string } };
@ApiTags('Routing rules')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'))
@Controller('merchants/:merchantId/routing-rules')
export class RoutingRuleController {
  constructor(private readonly service: RoutingRuleService) {}
  @Get()
  @ApiOperation({ summary: 'List payment routing rules' })
  list(
    @Req() req: AuthRequest,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
  ) {
    return this.service.list(req.user.userId, merchantId);
  }
  @Post()
  @ApiOperation({ summary: 'Create a payment routing rule' })
  create(
    @Req() req: AuthRequest,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Body() dto: CreateRoutingRuleDto,
  ) {
    return this.service.create(req.user.userId, merchantId, dto);
  }
  @Patch(':id')
  @ApiOperation({ summary: 'Update a payment routing rule' })
  update(
    @Req() req: AuthRequest,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateRoutingRuleDto,
  ) {
    return this.service.update(req.user.userId, merchantId, id, dto);
  }
  @Delete(':id')
  @ApiOperation({ summary: 'Delete a payment routing rule' })
  remove(
    @Req() req: AuthRequest,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.remove(req.user.userId, merchantId, id);
  }
}
