import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CandidateModule } from './candidate/candidate.module';
import { AuthModule } from './auth/auth.module';
import { CandidateProfile } from './candidate/entities/candidate-profile.entity';
import { CandidateSkill } from './candidate/entities/candidate-skill.entity';
import { CandidateSchema1795973046000 } from './database/migrations/1795973046000-CandidateSchema';
import { CreateSharedUsers1795973047000 } from './database/migrations/1795973047000-CreateSharedUsers';
import { User } from './users/entities/user.entity';
import { UsersModule } from './users/users.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const databaseUrl = config.get<string>('DATABASE_URL');
        if (!databaseUrl) throw new Error('DATABASE_URL must be configured before the backend can start.');
        return {
          type: 'postgres' as const,
          url: databaseUrl,
          entities: [CandidateProfile, CandidateSkill, User],
          migrations: [CandidateSchema1795973046000, CreateSharedUsers1795973047000],
          synchronize: false,
          migrationsRun: false,
        };
      },
    }),
    CandidateModule,
    UsersModule,
    AuthModule,
  ],
})
export class AppModule {}
