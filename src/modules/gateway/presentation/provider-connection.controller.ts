import {
  Controller,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBadGatewayResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import { AuthGuard } from '@nestjs/passport';
import { ProviderConnectionService } from '../application/provider-connection.service.js';

type AuthRequest = { user: { userId: string } };

@ApiTags('Merchant providers')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'))
@Controller('merchants/:merchantId/providers')
export class ProviderConnectionController {
  constructor(private readonly connections: ProviderConnectionService) {}

  @Post(':id/verify')
  @ApiOperation({
    summary: 'Verify the configured Settlix gateway account for this provider',
    description:
      'Checks Settlix server-side gateway credentials with a read-only provider API call. The merchant owner must then activate the provider.',
  })
  @ApiForbiddenResponse({ description: 'Merchant owner access required' })
  @ApiNotFoundResponse({ description: 'Provider is not registered' })
  @ApiBadGatewayResponse({ description: 'Gateway did not confirm credentials' })
  @ApiServiceUnavailableResponse({ description: 'Gateway configuration is missing' })
  verify(
    @Req() req: AuthRequest,
    @Param('merchantId', ParseUUIDPipe) merchantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.connections.verify(req.user.userId, merchantId, id);
  }
}
