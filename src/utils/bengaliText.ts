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
