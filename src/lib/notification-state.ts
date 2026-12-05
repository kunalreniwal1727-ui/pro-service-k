export interface NotificationReadState {
  id: string;
  read: boolean;
}

export function getUnreadNotificationIds(
  notifications: readonly NotificationReadState[],
): string[] {
  return notifications.filter((notification) => !notification.read).map((notification) => notification.id);
}

export function markNotificationsSeen<T extends NotificationReadState>(
  notifications: readonly T[],
  ids: readonly string[],
): T[] {
  const seenIds = new Set(ids);
  return notifications.map((notification) =>
    seenIds.has(notification.id) ? { ...notification, read: true } : notification,
  );
}