import { BilingualOption } from '../types';

/**
 * Normalizes an option string for equality check so that identical numeric/formula
 * options like "3448" vs "3448" or "75°" vs "75°" are shown ONLY ONCE.
 */
function normalizeForCompare(str: string): string {
  return (str || '')
    .replace(/\s+/g, '')
    .replace(/[.,।]+$/g, '')
    .replace(/₹|Rs\.?/gi, 'rs')
    .toLowerCase()
    .trim();
}

export function formatBilingualOption(
  opt: BilingualOption,
  separator: '/' | 'parens' = '/'
): string {
  const en = (opt.en || '').trim();
  const hi = (opt.hi || '').trim();

  if (!en && !hi) return '';
  if (!hi) return en;
  if (!en) return hi;

  if (normalizeForCompare(en) === normalizeForCompare(hi)) {
    return en;
  }

  if (separator === 'parens') {
    return `${en} (${hi})`;
  }
  return `${en} / ${hi}`;
}
