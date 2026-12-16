export type PendingKind = 'place' | 'area' | 'route';

export type PendingWrite = {
  id: string;
  kind: PendingKind;
  name: string;
  lng?: number;
  lat?: number;
  at: number;
};

const STORAGE_KEY = 'fieldmap:outbox';

export function readPending(): PendingWrite[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is PendingWrite =>
        typeof item === 'object' &&
        item !== null &&
        typeof item.id === 'string' &&
        typeof item.kind === 'string' &&
        typeof item.name === 'string' &&
        typeof item.at === 'number',
    );
  } catch {
    return [];
  }
}

function writePending(items: PendingWrite[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    return;
  }
}

export function addPending(item: Omit<PendingWrite, 'id' | 'at'>): PendingWrite {
  const pending: PendingWrite = {
    ...item,
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
    at: Date.now(),
  };
  writePending([...readPending(), pending]);
  return pending;
}

export function clearPending(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    return;
  }
}
