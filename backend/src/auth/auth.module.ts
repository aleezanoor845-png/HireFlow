import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { UsersModule } from '../users/users.module';
import { AuthController } from './auth.controller';
import { jwtModuleOptions } from './auth.config';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { RolesGuard } from './guards/roles.guard';
import { AccountAvatarService } from './account-avatar.service';

@Module({
  imports: [
    ConfigModule,
    UsersModule,
    JwtModule.registerAsync({ imports: [ConfigModule], inject: [ConfigService], useFactory: jwtModuleOptions }),
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtAuthGuard, RolesGuard, AccountAvatarService],
  exports: [AuthService, JwtAuthGuard, RolesGuard, JwtModule, UsersModule],
})
export class AuthModule {}
