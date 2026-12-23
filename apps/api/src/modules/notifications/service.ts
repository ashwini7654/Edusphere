import { notFound } from "../../lib/errors";
import type { InMemoryStore } from "../../lib/store";

export class NotificationsService {
  constructor(private readonly store: InMemoryStore) {}

  listForUser(userId: string, unreadOnly = false) {
    const mine = this.store.notifications
      .filter((n) => n.userId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const unreadCount = mine.filter((n) => !n.read).length;
    const items = unreadOnly ? mine.filter((n) => !n.read) : mine;
    return { items, unreadCount };
  }

  markRead(userId: string, notificationId: string) {
    const record = this.store.notifications.find(
      (n) => n.id === notificationId && n.userId === userId,
    );
    if (!record) {
      throw notFound("NOTIFICATION_NOT_FOUND", "Notification not found");
    }
    record.read = true;
    return record;
  }

  markAllRead(userId: string) {
    let updated = 0;
    for (const n of this.store.notifications) {
      if (n.userId === userId && !n.read) {
        n.read = true;
        updated += 1;
      }
    }
    return { updated };
  }
}
