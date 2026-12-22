const STANDARD_WINDOW = 200_000;
const EXTENDED_WINDOW = 1_000_000;

const STANDARD_MODELS = new Set([
  'claude-opus-4-6',
  'claude-opus-4-5',
  'claude-opus-4-1',
  'claude-opus-4',
  'claude-opus-4-0',
  'claude-sonnet-4-6',
  'claude-sonnet-4-5',
  'claude-sonnet-4',
  'claude-sonnet-4-0',
  'claude-haiku-4-5',
]);
const STANDARD_PREFIXES = ['claude-3-', 'claude-2', 'claude-instant'];
const DATE_SUFFIX = /[-@]\d{8}$/;

const isStandardModel = (id: string): boolean =>
  !id.startsWith('claude-') || STANDARD_MODELS.has(id.replace(DATE_SUFFIX, '')) || STANDARD_PREFIXES.some((prefix) => id.startsWith(prefix));

export function contextWindowOf(model: string, used: number): number {
  const id = model.toLowerCase();
  if (used > STANDARD_WINDOW || id.includes('[1m]')) return EXTENDED_WINDOW;
  return isStandardModel(id) ? STANDARD_WINDOW : EXTENDED_WINDOW;
}
