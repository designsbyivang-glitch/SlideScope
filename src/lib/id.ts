export function createStableId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
  }

  const fallback = Math.random().toString(36).slice(2, 14);
  return `${prefix}${fallback}`;
}
