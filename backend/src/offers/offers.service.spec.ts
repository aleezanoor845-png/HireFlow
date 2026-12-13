import { NotFoundException } from '@nestjs/common';
import { OffersService } from './offers.service';

describe('OffersService', () => {
  it('lists only offers attached to the authenticated candidate profile', async () => {
    const query: any = {};
    for (const method of ['innerJoin', 'where', 'select', 'orderBy', 'setParameter']) query[method] = jest.fn(() => query);
    query.getRawMany = jest.fn().mockResolvedValue([]);
    const service = new OffersService({ createQueryBuilder: jest.fn(() => query) } as never, {} as never);
    await service.listForCandidate('candidate-1');
    expect(query.where).toHaveBeenCalledWith('profile.userId = :userId', { userId: 'candidate-1' });
  });

  it('acknowledges an offer once and scopes the update to its owner', async () => {
    const query = jest.fn().mockResolvedValue([{ id: 'offer-1', candidateViewedAt: new Date() }]);
    const service = new OffersService({ query } as never, {} as never);
    await service.acknowledge('candidate-1', 'offer-1');
    expect(query).toHaveBeenCalledWith(expect.stringContaining('COALESCE(candidate_viewed_at, CURRENT_TIMESTAMP)'), ['offer-1', 'candidate-1']);
    expect(query.mock.calls[0][0]).toContain('profile.user_id = $2');
  });

  it('does not reveal or acknowledge another candidate’s offer', async () => {
    const service = new OffersService({ query: jest.fn().mockResolvedValue([]) } as never, {} as never);
    await expect(service.acknowledge('candidate-2', 'offer-1')).rejects.toBeInstanceOf(NotFoundException);
  });
});
