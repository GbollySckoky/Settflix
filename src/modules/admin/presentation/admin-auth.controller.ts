import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiProperty,
  ApiTags,
  ApiUnauthorizedResponse,
  ApiOkResponse,
} from '@nestjs/swagger';
import { IsEmail, IsString, IsNotEmpty, MaxLength } from 'class-validator';
import { AdminAuthService } from '../application/admin-auth.service.js';
import { AdminJwtGuard } from './admin-jwt.guard.js';
import { PlatformRoles, PlatformAdminGuard } from './platform-admin.guard.js';
import type { PlatformRole } from '../domain/admin.repository.js';

export class AdminLoginDto {
  @ApiProperty({ format: 'email', example: 'staff@example.com' })
  @IsEmail()
  @MaxLength(254)
  email: string;
  @ApiProperty({ format: 'password', writeOnly: true })
  @IsString()
  @IsNotEmpty()
  @MaxLength(1024)
  password: string;
}
@ApiTags('Settlix Admin Auth')
@Controller('admin/auth')
export class AdminAuthController {
  constructor(private readonly auth: AdminAuthService) {}
  @Post('login')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Sign in as verified, active Settlix staff' })
  @ApiOkResponse({
    description:
      'Use data.access_token in adminBearer. Expires in 900 seconds.',
  })
  @ApiUnauthorizedResponse({ description: 'Invalid staff credentials' })
  login(@Body() dto: AdminLoginDto) {
    return this.auth.login(dto.email, dto.password);
  }
  @Get('me')
  @Header('Cache-Control', 'no-store')
  @UseGuards(AdminJwtGuard, PlatformAdminGuard)
  @PlatformRoles('SUPER_ADMIN', 'ADMIN', 'FINANCE', 'SUPPORT')
  @ApiBearerAuth('adminBearer')
  @ApiOperation({
    summary: 'Get current staff identity and live platform role',
  })
  me(
    @Req()
    req: {
      user: { adminId: string; role: PlatformRole; email: string };
    },
  ) {
    const { adminId, email, role } = req.user;
    return { adminId, email, role };
  }
}
