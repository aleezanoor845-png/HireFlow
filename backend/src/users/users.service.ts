import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from './entities/user.entity';

@Injectable()
export class UsersService {
  constructor(@InjectRepository(User) private readonly users: Repository<User>) {}

  findById(id: string) {
    return this.users.findOne({
      where: { id },
      select: { id: true, email: true, fullName: true, role: true, status: true, createdAt: true, updatedAt: true },
    });
  }

  findByEmail(email: string) {
    return this.users.findOne({
      where: { email: email.trim().toLowerCase() },
      select: { id: true, email: true, fullName: true, role: true, status: true, createdAt: true, updatedAt: true },
    });
  }

  findByEmailForAuthentication(email: string) {
    return this.users.createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('user.email = :email', { email: email.trim().toLowerCase() })
      .getOne();
  }
}
