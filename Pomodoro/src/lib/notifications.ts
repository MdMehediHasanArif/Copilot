export function notificationSupported(): boolean {
  return typeof window !== "undefined" && "Notification" in window;
}

export async function requestNotificationPermission(): Promise<NotificationPermission | "unsupported"> {
  if (!notificationSupported()) {
    return "unsupported";
  }

  return Notification.requestPermission();
}

export function getNotificationPermission(): NotificationPermission | "unsupported" {
  if (!notificationSupported()) {
    return "unsupported";
  }

  return Notification.permission;
}

export function sendDesktopNotification(title: string, body: string): boolean {
  if (!notificationSupported() || Notification.permission !== "granted") {
    return false;
  }

  new Notification(title, { body });
  return true;
}