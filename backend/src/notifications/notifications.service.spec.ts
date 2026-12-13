import { NotificationsService } from './notifications.service';

describe('NotificationsService', () => {
  it('uses the recipient-scoped unique dedupe key when creating event notifications', async () => {
    const insert: any = { insert: jest.fn(() => insert), into: jest.fn(() => insert), values: jest.fn(() => insert), orIgnore: jest.fn(() => insert), execute: jest.fn() };
    const repository = { createQueryBuilder: jest.fn(() => insert), create: jest.fn(), save: jest.fn() };
    const service = new NotificationsService(repository as never);
    await service.create({ recipientUserId: 'user-1', category: 'OFFER', notificationType: 'OFFER_ISSUED', title: 'Offer', description: 'Review your offer.', referenceType: 'OFFER', referenceId: 'offer-1', dedupeKey: 'offer-issued:offer-1' });
    expect(insert.values).toHaveBeenCalledWith(expect.objectContaining({ recipientUserId: 'user-1', dedupeKey: 'offer-issued:offer-1' }));
    expect(insert.orIgnore).toHaveBeenCalled();
  });
});
