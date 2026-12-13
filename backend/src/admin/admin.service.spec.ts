import { ConflictException } from '@nestjs/common';
import { Company } from '../recruiter/entities/company.entity';
import { CompanyMembership } from '../recruiter/entities/company-membership.entity';
import { User } from '../users/entities/user.entity';
import { AdminService } from './admin.service';

describe('AdminService account approval', () => {
  const pendingAccount = { id: 'recruiter-1', role: 'RECRUITER', status: 'PENDING', requestedCompanyName: 'Moonlight', reviewedByUserId: null, reviewedAt: null, reviewNote: null };
  const setup = (existingCompany: unknown = null) => {
    const builder: any = {};
    for (const method of ['where', 'setLock']) builder[method] = jest.fn(() => builder);
    builder.getOne = jest.fn().mockResolvedValue({ ...pendingAccount });
    const userRepository = { createQueryBuilder: jest.fn(() => builder), save: jest.fn(async (value) => value) };
    const companyBuilder: any = { where: jest.fn(() => companyBuilder), getOne: jest.fn().mockResolvedValue(existingCompany) };
    const companyRepository = { createQueryBuilder: jest.fn(() => companyBuilder), save: jest.fn().mockResolvedValue({ id: 'company-1', name: 'Moonlight' }) };
    const membershipRepository = { insert: jest.fn().mockResolvedValue(undefined) };
    const repositories = new Map<unknown, unknown>([[User, userRepository], [Company, companyRepository], [CompanyMembership, membershipRepository]]);
    const manager = { getRepository: jest.fn((entity: unknown) => repositories.get(entity)), query: jest.fn().mockResolvedValue(undefined) };
    const dataSource = { transaction: jest.fn(async (callback) => callback(manager)) };
    const service = new AdminService(dataSource as never, {} as never, {} as never);
    return { service, dataSource, manager, builder, userRepository, companyRepository, companyBuilder, membershipRepository };
  };

  it('approves a recruiter and creates the company owner membership atomically', async () => {
    const { service, manager, userRepository, companyRepository, membershipRepository } = setup();
    await service.reviewAccount('admin-1', 'recruiter-1', { decision: 'APPROVE' });
    expect(manager.query).toHaveBeenCalledWith('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', ['moonlight']);
    expect(companyRepository.save).toHaveBeenCalledWith({ name: 'Moonlight', createdByUserId: 'recruiter-1' });
    expect(membershipRepository.insert).toHaveBeenCalledWith({ companyId: 'company-1', userId: 'recruiter-1', membershipRole: 'OWNER' });
    expect(userRepository.save).toHaveBeenCalledWith(expect.objectContaining({ status: 'ACTIVE', reviewedByUserId: 'admin-1', reviewedAt: expect.any(Date) }));
  });

  it('does not approve a recruiter into a duplicate company', async () => {
    const { service, companyBuilder, companyRepository, membershipRepository, userRepository } = setup({ id: 'company-existing' });
    await expect(service.reviewAccount('admin-1', 'recruiter-1', { decision: 'APPROVE' })).rejects.toBeInstanceOf(ConflictException);
    expect(companyBuilder.getOne).toHaveBeenCalled();
    expect(companyRepository.save).not.toHaveBeenCalled();
    expect(membershipRepository.insert).not.toHaveBeenCalled();
    expect(userRepository.save).not.toHaveBeenCalled();
  });
});

describe('AdminService account directory', () => {
  it('filters and paginates safe account fields without selecting authentication secrets', async () => {
    const directoryBuilder: any = {};
    for (const method of ['leftJoin', 'select', 'addSelect', 'groupBy', 'andWhere', 'orderBy', 'addOrderBy', 'skip', 'take']) directoryBuilder[method] = jest.fn(() => directoryBuilder);
    directoryBuilder.getRawMany = jest.fn().mockResolvedValue([{ id: 'user-1', fullName: 'Recruiter One', role: 'RECRUITER', status: 'PENDING' }]);
    const countBuilder: any = { andWhere: jest.fn(() => countBuilder), getCount: jest.fn().mockResolvedValue(21) };
    const users = { createQueryBuilder: jest.fn().mockReturnValueOnce(directoryBuilder).mockReturnValueOnce(countBuilder) };
    const service = new AdminService({} as never, users as never, {} as never);
    const result = await service.accounts({ role: 'RECRUITER', status: 'PENDING', search: 'recruiter', page: 2, pageSize: 10, sortBy: 'name', direction: 'asc' });

    expect(result).toMatchObject({ total: 21, page: 2, pageSize: 10, pageCount: 3 });
    expect(directoryBuilder.andWhere).toHaveBeenCalledWith('user.role = :role', { role: 'RECRUITER' });
    expect(directoryBuilder.andWhere).toHaveBeenCalledWith('user.status = :status', { status: 'PENDING' });
    expect(directoryBuilder.orderBy).toHaveBeenCalledWith(expect.stringContaining("user.status = 'PENDING'"), 'ASC');
    expect(directoryBuilder.addOrderBy).toHaveBeenCalledWith('user.fullName', 'ASC');
    expect(directoryBuilder.skip).toHaveBeenCalledWith(10);
    expect(directoryBuilder.select).not.toHaveBeenCalledWith(expect.stringContaining('passwordHash'));
  });
});
