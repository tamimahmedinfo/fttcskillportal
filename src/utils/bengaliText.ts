/**
 * Safely extract the first Bengali/Unicode grapheme cluster(s) for avatar initials
 * without splitting conjuncts (e.g., "প্রকৌশলী" -> "প্র", NOT "প্").
 */
export function getSafeInitials(name: string, maxGraphemes = 1): string {
  const cleaned = String(name || '').trim();
  if (!cleaned) return 'T';

  const firstWord = cleaned.split(/\s+/)[0] || cleaned;
  const count = Math.max(1, maxGraphemes);

  // Use Intl.Segmenter when available for accurate Bengali/Unicode grapheme clusters
  if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
    const segmenter = new Intl.Segmenter('bn', { granularity: 'grapheme' });
    const parts = Array.from(segmenter.segment(firstWord), (seg) => seg.segment);
    if (parts.length > 0) {
      return parts.slice(0, count).join('');
    }
  }

  // Fallback: take characters while keeping virama/hasanta conjuncts intact
  const codePoints = Array.from(firstWord);
  const out: string[] = [];
  let clusters = 0;
  for (let i = 0; i < codePoints.length && clusters < count; i += 1) {
    out.push(codePoints[i]);
    const next = codePoints[i + 1];
    // Continue if current or next char is Bengali hasanta (\u09CD) or combining vowel/sign
    if (
      codePoints[i] === '\u09CD' ||
      (next && /[\u0981-\u0983\u09BC\u09BE-\u09CD\u09D7]/.test(next))
    ) {
      continue;
    }
    clusters += 1;
  }
  return out.join('').replace(/\u09CD$/g, '') || 'T';
}

const BN_TO_EN_DIGIT_MAP: Record<string, string> = {
  '০': '0',
  '১': '1',
  '২': '2',
  '৩': '3',
  '৪': '4',
  '৫': '5',
  '৬': '6',
  '৭': '7',
  '৮': '8',
  '৯': '9',
};

/**
 * Convert Bengali numerals (০-৯) to ASCII digits (0-9).
 */
export function toEnglishDigits(input: string): string {
  return String(input || '').replace(/[০-৯]/g, (ch) => BN_TO_EN_DIGIT_MAP[ch] ?? ch);
}

/**
 * Convert typed or pasted input (including Bengali numerals) into ASCII digits only.
 */
export function sanitizeDigitsInput(input: string, maxLen?: number): string {
  const digits = toEnglishDigits(input).replace(/[^0-9]/g, '');
  return typeof maxLen === 'number' ? digits.slice(0, maxLen) : digits;
}

/**
 * Normalize typed or pasted Bangladesh mobile input (supports Bengali numerals, spaces, hyphens, +880).
 */
export function sanitizePhoneInput(input: string, maxLen = 11): string {
  let digits = toEnglishDigits(input).replace(/[^0-9]/g, '');
  if (digits.startsWith('880') && digits.length >= 13) {
    digits = digits.slice(2);
  }
  return digits.slice(0, maxLen);
}

