import { UsersService } from './users.service';

describe('UsersService', () => {
  const publicFields = {
    id: true,
    email: true,
    fullName: true,
    role: true,
    status: true,
    createdAt: true,
    updatedAt: true,
  };

  it('looks up an account by ID without selecting its password hash', async () => {
    const users = { findOne: jest.fn().mockResolvedValue(null) };
    const service = new UsersService(users as never);

    await service.findById('user-id');

    expect(users.findOne).toHaveBeenCalledWith({ where: { id: 'user-id' }, select: publicFields });
  });

  it('normalizes email lookup and does not select the password hash', async () => {
    const users = { findOne: jest.fn().mockResolvedValue(null) };
    const service = new UsersService(users as never);

    await service.findByEmail('  CANDIDATE@Example.com ');

    expect(users.findOne).toHaveBeenCalledWith({ where: { email: 'candidate@example.com' }, select: publicFields });
  });
});
