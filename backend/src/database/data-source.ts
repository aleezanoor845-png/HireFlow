import 'reflect-metadata';
import 'dotenv/config';
import { DataSource } from 'typeorm';
import { CandidateProfile } from '../candidate/entities/candidate-profile.entity';
import { CandidateSkill } from '../candidate/entities/candidate-skill.entity';
import { CandidateSchema1795973046000 } from './migrations/1795973046000-CandidateSchema';
import { CreateSharedUsers1795973047000 } from './migrations/1795973047000-CreateSharedUsers';
import { User } from '../users/entities/user.entity';

export default new DataSource({
  type: 'postgres',
  url: process.env.DATABASE_URL,
  entities: [CandidateProfile, CandidateSkill, User],
  migrations: [CandidateSchema1795973046000, CreateSharedUsers1795973047000],
  synchronize: false,
});
