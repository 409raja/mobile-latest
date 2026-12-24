export type FailureKind = 'offline' | 'timeout' | 'permission' | 'session' | 'error';
export class RequestFailure extends Error {
  constructor(message: string, public kind: FailureKind, public status?: number) { super(message); this.name = 'RequestFailure'; }
}
export function failureKind(error: unknown): FailureKind {
  if (error instanceof RequestFailure) return error.kind;
  const text = error instanceof Error ? error.message : String(error || '');
  if (/session expired|please login/i.test(text)) return 'session';
  if (/permission.*(denied|required)|not (allowed|enabled)|forbidden/i.test(text)) return 'permission';
  if (/timed? out|timeout/i.test(text)) return 'timeout';
  if (/no internet|offline/i.test(text)) return 'offline';
  return 'error';
}
const listeners = new Set<() => void>();
export function onSessionExpired(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; }
export function notifySessionExpired() { listeners.forEach(listener => listener()); }
