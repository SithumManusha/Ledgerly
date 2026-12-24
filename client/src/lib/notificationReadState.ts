/**
 * Remembers which notifications were read, per user, in this browser.
 * Notification ids are stable, so an id stays read until the event itself changes.
 */
const storageKey = (userId: number) => `ledgerly-read-notifications-${userId}`;

export function loadReadIds(userId: number): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(storageKey(userId)) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

/** Adds ids to the read list and drops ones that are no longer in the feed. */
export function markIdsRead(userId: number, ids: string[], currentIds: string[]): string[] {
  const current = new Set(currentIds);
  const next = Array.from(new Set([...loadReadIds(userId), ...ids])).filter(id => current.has(id));
  try {
    localStorage.setItem(storageKey(userId), JSON.stringify(next));
  } catch {
    // Storage can be blocked or full; the read state then lasts until the page reloads.
  }
  return next;
}
