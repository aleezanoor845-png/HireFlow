import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { OfferLetter } from './entities/offer-letter.entity';
import { OffersController, RecruiterOffersController } from './offers.controller';
import { OffersService } from './offers.service';

@Module({
  imports: [AuthModule, TypeOrmModule.forFeature([OfferLetter])],
  controllers: [OffersController, RecruiterOffersController],
  providers: [OffersService],
})
export class OffersModule {}
