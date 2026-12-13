import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Query, UseGuards } from '@nestjs/common';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { USER_ROLES } from '../common/roles';
import { AdminAccountQueryDto, ReviewAccountDto } from './dto/review-account.dto';
import { AdminService } from './admin.service';

@Controller('admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(USER_ROLES.ADMIN)
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get('dashboard') dashboard() { return this.admin.dashboard(); }
  @Get('accounts/pending') pendingAccounts() { return this.admin.pendingAccounts(); }
  @Get('accounts') accounts(@Query() query: AdminAccountQueryDto) { return this.admin.accounts(query); }
  @Get('accounts/:accountId') account(@Param('accountId', ParseUUIDPipe) accountId: string) { return this.admin.accountDetails(accountId); }
  @Get('companies') companies() { return this.admin.companiesList(); }
  @Get('companies/:companyId') company(@Param('companyId', ParseUUIDPipe) companyId: string) { return this.admin.companyDetails(companyId); }
  @Patch('accounts/:accountId/review') review(@CurrentUser() user: AuthenticatedUser, @Param('accountId', ParseUUIDPipe) accountId: string, @Body() dto: ReviewAccountDto) {
    return this.admin.reviewAccount(user.id, accountId, dto);
  }
}
