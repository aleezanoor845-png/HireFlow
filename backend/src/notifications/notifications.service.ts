import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { Notification } from './notification.entity';

@Injectable()
export class NotificationsService {
  constructor(@InjectRepository(Notification) private readonly notifications: Repository<Notification>) {}

  async create(input: Pick<Notification, 'recipientUserId' | 'category' | 'notificationType' | 'title' | 'description' | 'referenceType' | 'referenceId' | 'dedupeKey'>) {
    if (input.dedupeKey) {
      await this.notifications.createQueryBuilder().insert().into(Notification).values(input).orIgnore().execute();
      return;
    }
    await this.notifications.save(this.notifications.create(input));
  }

  async list(userId: string, limit = 50) {
    const items = await this.notifications.find({ where: { recipientUserId: userId }, order: { createdAt: 'DESC' }, take: Math.min(Math.max(limit, 1), 100) });
    const unreadCount = await this.notifications.countBy({ recipientUserId: userId, readAt: IsNull() });
    return { items, unreadCount };
  }

  async markRead(userId: string, id: string) {
    const result = await this.notifications.createQueryBuilder().update().set({ readAt: () => 'COALESCE(read_at, CURRENT_TIMESTAMP)' }).where('id = :id AND recipient_user_id = :userId', { id, userId }).execute();
    if (!result.affected) throw new NotFoundException('Notification not found.');
    return { id, read: true };
  }

  async markAllRead(userId: string) {
    const result = await this.notifications.createQueryBuilder().update().set({ readAt: () => 'CURRENT_TIMESTAMP' }).where('recipient_user_id = :userId AND read_at IS NULL', { userId }).execute();
    return { updated: result.affected ?? 0 };
  }
}
