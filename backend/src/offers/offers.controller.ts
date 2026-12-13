import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { USER_ROLES } from '../common/roles';
import { OffersService } from './offers.service';
import { IsIn } from 'class-validator';

class OfferResponseDto { @IsIn(['ACCEPTED', 'REJECTED']) status!: 'ACCEPTED' | 'REJECTED'; }

@Controller('candidate/me/offers')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(USER_ROLES.CANDIDATE)
export class OffersController {
  constructor(private readonly offers: OffersService) {}

  @Get() list(@CurrentUser() user: AuthenticatedUser) { return this.offers.listForCandidate(user.id); }
  @Patch(':offerId/acknowledge') acknowledge(@CurrentUser() user: AuthenticatedUser, @Param('offerId', ParseUUIDPipe) offerId: string) { return this.offers.acknowledge(user.id, offerId); }
  @Post(':offerId/respond') respond(@CurrentUser() user: AuthenticatedUser, @Param('offerId', ParseUUIDPipe) offerId: string, @Body() dto: OfferResponseDto) { return this.offers.respond(user.id, offerId, dto.status); }
}

@Controller('recruiter/companies/:companyId/offers')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(USER_ROLES.RECRUITER)
export class RecruiterOffersController {
  constructor(private readonly offers: OffersService) {}
  @Get() list(@CurrentUser() user: AuthenticatedUser, @Param('companyId', ParseUUIDPipe) companyId: string) { return this.offers.listForCompany(user.id, companyId); }
  @Patch(':offerId/withdraw') withdraw(@CurrentUser() user: AuthenticatedUser, @Param('companyId', ParseUUIDPipe) companyId: string, @Param('offerId', ParseUUIDPipe) offerId: string) { return this.offers.withdrawForCompany(user.id, companyId, offerId); }
}
