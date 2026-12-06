import { Body, Controller, Delete, Get, Header, HttpCode, HttpStatus, Patch, Post, StreamableFile, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { CurrentUser } from './decorators/current-user.decorator';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { RegisterCandidateDto } from './dto/register-candidate.dto';
import type { AuthenticatedUser } from './auth.types';
import { AccountAvatarService, MAX_ACCOUNT_AVATAR_BYTES } from './account-avatar.service';
import { UpdateAccountProfileDto } from './dto/update-account-profile.dto';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService, private readonly avatars: AccountAvatarService) {}

  @Post('register') register(@Body() dto: RegisterCandidateDto) { return this.auth.registerAccount(dto); }
  @Post('login')
  @HttpCode(HttpStatus.OK)
  login(@Body() dto: LoginDto) { return this.auth.login(dto); }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  currentUser(@CurrentUser() user: AuthenticatedUser) { return { user }; }

  @Patch('me/profile')
  @UseGuards(JwtAuthGuard)
  updateProfile(@CurrentUser() user: AuthenticatedUser, @Body() dto: UpdateAccountProfileDto) { return this.auth.updateProfile(user.id, dto); }

  @Post('me/avatar')
  @UseGuards(JwtAuthGuard)
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: MAX_ACCOUNT_AVATAR_BYTES, files: 1 } }))
  uploadAvatar(@CurrentUser() user: AuthenticatedUser, @UploadedFile() file: Express.Multer.File) { return this.avatars.upload(user.id, file); }

  @Get('me/avatar')
  @UseGuards(JwtAuthGuard)
  @Header('Cache-Control', 'private, no-store')
  async getAvatar(@CurrentUser() user: AuthenticatedUser) {
    const avatar = await this.avatars.get(user.id);
    return new StreamableFile(avatar.file, { type: avatar.mimeType });
  }

  @Delete('me/avatar')
  @UseGuards(JwtAuthGuard)
  removeAvatar(@CurrentUser() user: AuthenticatedUser) { return this.avatars.remove(user.id); }
}
