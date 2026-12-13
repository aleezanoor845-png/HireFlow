import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { USER_ROLES, USER_STATUSES } from '../common/roles';
import { Company } from '../recruiter/entities/company.entity';
import { CompanyMembership } from '../recruiter/entities/company-membership.entity';
import { User } from '../users/entities/user.entity';
import { ReviewAccountDto } from './dto/review-account.dto';

@Injectable()
export class AdminService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(Company) private readonly companies: Repository<Company>,
  ) {}

  async dashboard() {
    const [totalUsers, candidates, recruiters, interviewers, pendingRecruiters, pendingInterviewers, approvedAccounts, rejectedAccounts, companies, recentRegistrations] = await Promise.all([
      this.users.count(),
      this.users.countBy({ role: USER_ROLES.CANDIDATE }),
      this.users.countBy({ role: USER_ROLES.RECRUITER }),
      this.users.countBy({ role: USER_ROLES.INTERVIEWER }),
      this.users.countBy({ role: USER_ROLES.RECRUITER, status: USER_STATUSES.PENDING }),
      this.users.countBy({ role: USER_ROLES.INTERVIEWER, status: USER_STATUSES.PENDING }),
      this.users.countBy({ status: USER_STATUSES.ACTIVE }),
      this.users.countBy([{ role: USER_ROLES.RECRUITER, status: USER_STATUSES.REJECTED }, { role: USER_ROLES.INTERVIEWER, status: USER_STATUSES.REJECTED }]),
      this.companies.count(),
      this.users.createQueryBuilder('user').where("user.createdAt >= CURRENT_TIMESTAMP - INTERVAL '30 days'").getCount(),
    ]);
    return { totalUsers, candidates, recruiters, interviewers, pendingRecruiters, pendingInterviewers, pendingRequests: pendingRecruiters + pendingInterviewers, approvedAccounts, rejectedAccounts, companies, recentRegistrations };
  }

  pendingAccounts() {
    return this.users.createQueryBuilder('user')
      .where('user.status = :status', { status: USER_STATUSES.PENDING })
      .andWhere('user.role IN (:...roles)', { roles: [USER_ROLES.RECRUITER, USER_ROLES.INTERVIEWER] })
      .select(['user.id', 'user.email', 'user.fullName', 'user.role', 'user.status', 'user.requestedCompanyName', 'user.createdAt'])
      .orderBy('user.createdAt', 'ASC').getMany();
  }

  async accounts(filters: { role?: string; status?: string; search?: string; page?: number; pageSize?: number; sortBy?: string; direction?: string } = {}) {
    const page = Math.max(1, filters.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, filters.pageSize ?? 20));
    const query = this.users.createQueryBuilder('user')
      .leftJoin(CompanyMembership, 'membership', 'membership.userId = user.id')
      .leftJoin(Company, 'company', 'company.id = membership.companyId')
      .select('user.id', 'id')
      .addSelect('user.email', 'email')
      .addSelect('user.fullName', 'fullName')
      .addSelect('user.role', 'role')
      .addSelect('user.status', 'status')
      .addSelect('user.requestedCompanyName', 'requestedCompanyName')
      .addSelect('user.createdAt', 'createdAt')
      .addSelect('user.reviewedAt', 'reviewedAt')
      .addSelect('user.reviewNote', 'reviewNote')
      .addSelect("COALESCE(string_agg(DISTINCT company.name, ', '), '')", 'companyNames')
      .addSelect('COUNT(DISTINCT company.id)::int', 'companyCount')
      .groupBy('user.id');
    if (filters.role) query.andWhere('user.role = :role', { role: filters.role });
    if (filters.status) query.andWhere('user.status = :status', { status: filters.status });
    const search = filters.search?.trim().slice(0, 120);
    if (search) query.andWhere('(LOWER(user.fullName) LIKE :search OR LOWER(user.email) LIKE :search)', { search: `%${search.toLowerCase()}%` });
    const countQuery = this.users.createQueryBuilder('user');
    if (filters.role) countQuery.andWhere('user.role = :role', { role: filters.role });
    if (filters.status) countQuery.andWhere('user.status = :status', { status: filters.status });
    if (search) countQuery.andWhere('(LOWER(user.fullName) LIKE :search OR LOWER(user.email) LIKE :search)', { search: `%${search.toLowerCase()}%` });
    const total = await countQuery.getCount();
    const sortExpression: Record<string, string> = { name: 'user.fullName', email: 'user.email', createdAt: 'user.createdAt', status: 'user.status' };
    const direction = filters.direction?.toUpperCase() === 'ASC' ? 'ASC' : 'DESC';
    const items = await query.orderBy("CASE WHEN user.status = 'PENDING' AND user.role IN ('RECRUITER', 'INTERVIEWER') THEN 0 ELSE 1 END", 'ASC')
      .addOrderBy(sortExpression[filters.sortBy ?? 'createdAt'] ?? 'user.createdAt', direction)
      .skip((page - 1) * pageSize).take(pageSize).getRawMany();
    return { items, total, page, pageSize, pageCount: Math.ceil(total / pageSize) };
  }

  async accountDetails(accountId: string) {
    const account = await this.users.createQueryBuilder('user')
      .select(['user.id', 'user.email', 'user.fullName', 'user.role', 'user.status', 'user.requestedCompanyName', 'user.createdAt', 'user.reviewedAt', 'user.reviewNote'])
      .where('user.id = :accountId', { accountId }).getOne();
    if (!account) throw new NotFoundException('Account not found.');
    const companies = await this.dataSource.query(`SELECT company.id, company.name, membership.membership_role AS "membershipRole"
      FROM company_memberships membership INNER JOIN companies company ON company.id = membership.company_id
      WHERE membership.user_id = $1 ORDER BY company.name`, [accountId]);
    return { ...account, companies };
  }

  companiesList() {
    return this.companies.createQueryBuilder('company')
      .leftJoin(CompanyMembership, 'membership', 'membership.companyId = company.id AND membership.membershipRole = :owner', { owner: 'OWNER' })
      .leftJoin(User, 'owner', 'owner.id = membership.userId')
      .leftJoin(CompanyMembership, 'all_members', 'all_members.companyId = company.id')
      .select(['company.id AS id', 'company.name AS name', 'company.industry AS industry', 'company.location AS location', 'company.website AS website', 'company.description AS description', 'company.createdAt AS "createdAt"', 'owner.fullName AS "ownerName"', 'owner.email AS "ownerEmail"'])
      .addSelect('COUNT(DISTINCT all_members.userId)::int', 'memberCount')
      .groupBy('company.id').addGroupBy('owner.fullName').addGroupBy('owner.email')
      .orderBy('company.createdAt', 'DESC').getRawMany();
  }

  async companyDetails(companyId: string) {
    const company = await this.companies.findOneBy({ id: companyId });
    if (!company) throw new NotFoundException('Company not found.');
    const members = await this.dataSource.query(`SELECT users.id, users.full_name AS "fullName", users.email, users.role, users.status,
        membership.membership_role AS "membershipRole", membership.created_at AS "joinedAt"
      FROM company_memberships membership INNER JOIN users ON users.id = membership.user_id
      WHERE membership.company_id = $1 ORDER BY membership.membership_role, users.full_name`, [companyId]);
    return { ...company, memberCount: members.length, members };
  }

  async reviewAccount(adminId: string, accountId: string, dto: ReviewAccountDto) {
    return this.dataSource.transaction(async (manager) => {
      const users = manager.getRepository(User);
      const account = await users.createQueryBuilder('user').where('user.id = :accountId', { accountId }).setLock('pessimistic_write').getOne();
      if (!account || (account.role !== USER_ROLES.RECRUITER && account.role !== USER_ROLES.INTERVIEWER)) throw new NotFoundException('Pending account not found.');
      if (account.status !== USER_STATUSES.PENDING) throw new ConflictException('This account has already been reviewed.');

      if (dto.decision === 'APPROVE' && account.role === USER_ROLES.RECRUITER) {
        const companyName = account.requestedCompanyName?.trim();
        if (!companyName) throw new ConflictException('Recruiter registration does not include a company name.');
        await manager.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [companyName.toLocaleLowerCase()]);
        const duplicate = await manager.getRepository(Company).createQueryBuilder('company').where('LOWER(company.name) = LOWER(:name)', { name: companyName }).getOne();
        if (duplicate) throw new ConflictException('A company with this name already exists. Review the request before approving it.');
        const company = await manager.getRepository(Company).save({ name: companyName, createdByUserId: account.id });
        await manager.getRepository(CompanyMembership).insert({ companyId: company.id, userId: account.id, membershipRole: 'OWNER' });
      }

      account.status = dto.decision === 'APPROVE' ? USER_STATUSES.ACTIVE : USER_STATUSES.REJECTED;
      account.reviewedByUserId = adminId;
      account.reviewedAt = new Date();
      account.reviewNote = dto.note?.trim() || null;
      const saved = await users.save(account);
      return { id: saved.id, role: saved.role, status: saved.status, reviewedAt: saved.reviewedAt };
    });
  }
}
