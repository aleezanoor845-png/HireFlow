import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { RecruiterService } from './recruiter.service';

describe('RecruiterService', () => {
  const memberships = { findOneBy: jest.fn() };
  const companies = { findOneBy: jest.fn(), findOneByOrFail: jest.fn(), save: jest.fn() };
  const service = new RecruiterService(
    {} as never,
    companies as never,
    memberships as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
  );

  beforeEach(() => jest.clearAllMocks());

  it('does not reveal a company to a non-member', async () => {
    memberships.findOneBy.mockResolvedValue(null);
    await expect(service.getCompany('user-1', 'company-1')).rejects.toBeInstanceOf(NotFoundException);
    expect(companies.findOneBy).not.toHaveBeenCalled();
  });

  it('does not allow ordinary recruiters to edit company details', async () => {
    memberships.findOneBy.mockResolvedValue({ membershipRole: 'RECRUITER' });
    await expect(service.updateCompany('user-1', 'company-1', { name: 'Harbor Works' })).rejects.toBeInstanceOf(ForbiddenException);
    expect(companies.save).not.toHaveBeenCalled();
  });

  it('allows a company owner to update company details', async () => {
    memberships.findOneBy.mockResolvedValue({ membershipRole: 'OWNER' });
    companies.findOneBy.mockResolvedValue({ id: 'company-1', name: 'Harbor Works', description: null, website: null, industry: null, location: null });
    companies.save.mockImplementation(async (company) => company);
    const result = await service.updateCompany('user-1', 'company-1', { name: 'Harbor & Pine' });
    expect(result.name).toBe('Harbor & Pine');
    expect(companies.save).toHaveBeenCalledTimes(1);
  });
});
