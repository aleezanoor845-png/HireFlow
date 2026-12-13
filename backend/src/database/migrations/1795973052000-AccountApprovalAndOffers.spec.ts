import { AccountApprovalAndOffers1795973052000 } from './1795973052000-AccountApprovalAndOffers';

describe('AccountApprovalAndOffers1795973052000', () => {
  it('adds review fields and a unique offer per application', async () => {
    const query = jest.fn().mockResolvedValue(undefined);
    await new AccountApprovalAndOffers1795973052000().up({ query } as never);
    expect(query).toHaveBeenCalledWith(expect.stringContaining('requested_company_name'));
    expect(query).toHaveBeenCalledWith(expect.stringContaining('application_id uuid NOT NULL UNIQUE'));
  });

  it('refuses rollback when approval or offer data exists', async () => {
    const query = jest.fn().mockResolvedValueOnce(undefined).mockResolvedValueOnce([{ has_offers: true, has_review_data: false }]);
    await expect(new AccountApprovalAndOffers1795973052000().down({ query, isTransactionActive: true } as never))
      .rejects.toThrow('Refusing to remove account review or offer data');
    expect(query).toHaveBeenNthCalledWith(1, 'LOCK TABLE users, offer_letters IN ACCESS EXCLUSIVE MODE');
    expect(query).toHaveBeenCalledTimes(2);
  });

  it('refuses rollback when any account review metadata exists', async () => {
    const query = jest.fn().mockResolvedValueOnce(undefined).mockResolvedValueOnce([{ has_offers: false, has_review_data: true }]);
    await expect(new AccountApprovalAndOffers1795973052000().down({ query, isTransactionActive: true } as never))
      .rejects.toThrow('Refusing to remove account review or offer data');
    expect(query).toHaveBeenCalledTimes(2);
  });
});
