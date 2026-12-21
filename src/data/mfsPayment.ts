export type MfsProvider = 'bKash' | 'Nagad' | 'Rocket';

export interface MfsProviderMeta {
  id: MfsProvider;
  labelEn: string;
  labelBn: string;
  shortCode: string;
  brandColor: string;
  accentBg: string;
  ussdCode: string;
  appActionBn: string;
  trxPlaceholder: string;
  trxHintBn: string;
  minLen: number;
  maxLen: number;
}

export const MFS_PROVIDER_LIST: MfsProvider[] = ['bKash', 'Nagad', 'Rocket'];

export const MFS_PROVIDER_META: Record<MfsProvider, MfsProviderMeta> = {
  bKash: {
    id: 'bKash',
    labelEn: 'bKash',
    labelBn: 'বিকাশ',
    shortCode: 'bK',
    brandColor: '#e2136e',
    accentBg: '#fdf2f8',
    ussdCode: '*247#',
    appActionBn: 'bKash অ্যাপ থেকে "Payment" অথবা "Send Money" করুন',
    trxPlaceholder: 'যেমন: BK261210A41 বা CIH4928KL',
    trxHintBn: '৮–১২ অক্ষরের ইংরেজি বর্ণ ও সংখ্যার TrxID দিন (স্পেস ছাড়া)',
    minLen: 8,
    maxLen: 12,
  },
  Nagad: {
    id: 'Nagad',
    labelEn: 'Nagad',
    labelBn: 'নগদ',
    shortCode: 'Ng',
    brandColor: '#f26522',
    accentBg: '#fff7ed',
    ussdCode: '*167#',
    appActionBn: 'Nagad অ্যাপ থেকে "Merchant Pay" অথবা "Send Money" করুন',
    trxPlaceholder: 'যেমন: NG261212B82 বা 72AB49CD',
    trxHintBn: '৮–১২ অক্ষরের ইংরেজি বর্ণ ও সংখ্যার TxnID দিন (স্পেস ছাড়া)',
    minLen: 8,
    maxLen: 12,
  },
  Rocket: {
    id: 'Rocket',
    labelEn: 'Rocket',
    labelBn: 'রকেট',
    shortCode: 'Rc',
    brandColor: '#8c3494',
    accentBg: '#faf5ff',
    ussdCode: '*322#',
    appActionBn: 'Rocket অ্যাপ থেকে "Merchant Pay" অথবা "Send Money" করুন',
    trxPlaceholder: 'যেমন: RC261213C90 বা 4812904412',
    trxHintBn: '৮–১৪ অক্ষরের ইংরেজি বর্ণ বা সংখ্যার TxnId দিন (স্পেস ছাড়া)',
    minLen: 8,
    maxLen: 14,
  },
};

export interface ParsedMfsStatementEntry {
  provider: MfsProvider;
  trxId: string;
  amount: number;
  senderMobile?: string;
  reference?: string;
  rawSnippet: string;
}

export function isMfsProvider(val: unknown): val is MfsProvider {
  return val === 'bKash' || val === 'Nagad' || val === 'Rocket';
}

export function normalizeTrxId(raw: string): string {
  return String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 24);
}

export function normalizeBdMobile(raw?: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.startsWith('8801') && digits.length === 13) {
    return digits.slice(2);
  }
  return digits.slice(0, 11);
}

export function validateTrxIdFormat(
  provider: MfsProvider,
  raw: string
): { valid: boolean; normalized: string; message?: string } {
  const normalized = normalizeTrxId(raw);
  const meta = MFS_PROVIDER_META[provider];

  if (!normalized) {
    return {
      valid: false,
      normalized,
      message: `${meta.labelBn} ট্রানজেকশন আইডি (TrxID) লিখুন।`,
    };
  }
  if (normalized.length < meta.minLen || normalized.length > meta.maxLen) {
    return {
      valid: false,
      normalized,
      message: `${meta.labelBn} TrxID সাধারণত ${meta.minLen}–${meta.maxLen} অক্ষরের হয়।`,
    };
  }
  if (!/^[A-Z0-9]+$/.test(normalized)) {
    return {
      valid: false,
      normalized,
      message: 'TrxID শুধুমাত্র ইংরেজি বর্ণ (A-Z) ও সংখ্যা (0-9) দিয়ে গঠিত হবে।',
    };
  }
  // Reject obvious dummy repeated characters like 00000000 or AAAAAAAA
  if (/^([A-Z0-9])\1+$/.test(normalized)) {
    return {
      valid: false,
      normalized,
      message: 'সঠিক ট্রানজেকশন আইডি দিন (একই অক্ষর পুনরাবৃত্তি গ্রহণযোগ্য নয়)।',
    };
  }
  return { valid: true, normalized };
}

export function generatePaymentIntentRef(existingRefs: string[], now = new Date()): string {
  const ym = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
  const prefix = `PAY-${ym}-`;
  let maxNum = 0;
  for (const r of existingRefs) {
    if (r.startsWith(prefix)) {
      const n = Number(r.slice(prefix.length));
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  return `${prefix}${String(maxNum + 1).padStart(4, '0')}`;
}

function detectProviderFromText(text: string): MfsProvider | null {
  const lower = text.toLowerCase();
  if (lower.includes('bkash') || lower.includes('বিকাশ')) return 'bKash';
  if (lower.includes('nagad') || lower.includes('নগদ')) return 'Nagad';
  if (lower.includes('rocket') || lower.includes('dbbl') || lower.includes('রকেট')) return 'Rocket';
  return null;
}

function parseSingleSmsBlock(block: string): ParsedMfsStatementEntry | null {
  const cleaned = block.trim();
  if (cleaned.length < 10) return null;

  // CSV line format: provider,trxId,amount[,senderMobile][,reference]
  if (/^(bKash|Nagad|Rocket)\s*,\s*[A-Za-z0-9]{6,20}\s*,\s*\d+/i.test(cleaned)) {
    const parts = cleaned.split(',').map((s) => s.trim());
    const pLower = parts[0].toLowerCase();
    const provider: MfsProvider =
      pLower === 'bkash' ? 'bKash' : pLower === 'nagad' ? 'Nagad' : 'Rocket';
    const trxId = normalizeTrxId(parts[1]);
    const amount = Math.round(Number(parts[2].replace(/[^\d.]/g, '')));
    if (!trxId || !Number.isFinite(amount) || amount <= 0) return null;
    const senderMobile = parts[3] ? normalizeBdMobile(parts[3]) : undefined;
    const reference = parts[4] ? parts[4].slice(0, 60) : undefined;
    return {
      provider,
      trxId,
      amount,
      senderMobile: senderMobile && senderMobile.length === 11 ? senderMobile : undefined,
      reference,
      rawSnippet: cleaned.slice(0, 260),
    };
  }

  // Extract TrxID / TxnID / Transaction ID
  const trxMatch = cleaned.match(
    /(?:trx\s*id|txn\s*id|transaction\s*id|trans\.?\s*id|trxn\s*id)\s*[:\-]?\s*([A-Za-z0-9]{8,16})/i
  );
  if (!trxMatch) return null;
  const trxId = normalizeTrxId(trxMatch[1]);
  if (trxId.length < 8) return null;

  // Extract amount: Tk 500.00, BDT 500, Amount: Tk 1,500.00, ৳500
  const amtMatch =
    cleaned.match(/(?:tk\.?|bdt|৳|amount\s*[:\-]?\s*(?:tk\.?|bdt|৳)?)\s*([0-9][0-9,]*(?:\.\d{1,2})?)/i) ||
    cleaned.match(/received\s+([0-9][0-9,]*(?:\.\d{1,2})?)/i);
  if (!amtMatch) return null;
  const amount = Math.round(Number(amtMatch[1].replace(/,/g, '')));
  if (!Number.isFinite(amount) || amount <= 0 || amount > 500000) return null;

  // Detect provider from text or TrxID prefix
  let provider = detectProviderFromText(cleaned);
  if (!provider) {
    if (trxId.startsWith('BK')) provider = 'bKash';
    else if (trxId.startsWith('NG')) provider = 'Nagad';
    else if (trxId.startsWith('RC')) provider = 'Rocket';
    else if (/\btxn\s*id\b/i.test(cleaned)) provider = 'Nagad';
    else if (/\btrx\s*id\b/i.test(cleaned)) provider = 'bKash';
    else return null;
  }

  const mobMatch = cleaned.match(/(?:\+?88)?(01[3-9]\d{8})/);
  const senderMobile = mobMatch ? mobMatch[1] : undefined;

  const refMatch = cleaned.match(/(?:ref(?:erence)?|roll|note)\s*[:\-]?\s*([A-Za-z0-9\-_/]{2,32})/i);
  const reference = refMatch ? refMatch[1].trim() : undefined;

  return {
    provider,
    trxId,
    amount,
    senderMobile,
    reference,
    rawSnippet: cleaned.slice(0, 260),
  };
}

/**
 * Parses one or more Bangladesh MFS (bKash, Nagad, Rocket) merchant SMS messages
 * or CSV lines (`bKash,BK261210A41,500,01712345678,DBP-101`).
 */
export function parseMfsSmsText(rawInput: string): ParsedMfsStatementEntry[] {
  const text = String(rawInput || '').trim();
  if (!text) return [];

  // First split by blank lines or newline boundaries carefully:
  // If lines look like CSV or individual SMS messages, parse per block/line.
  const blocks = text.split(/\n{2,}/).flatMap((chunk) => {
    const lines = chunk
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    const looksLikeLineList = lines.every(
      (l) =>
        /^(bKash|Nagad|Rocket)\s*,/i.test(l) ||
        /(?:trx\s*id|txn\s*id|transaction\s*id)/i.test(l)
    );
    return looksLikeLineList ? lines : [lines.join(' ')];
  });

  const seen = new Set<string>();
  const results: ParsedMfsStatementEntry[] = [];
  for (const block of blocks) {
    const parsed = parseSingleSmsBlock(block);
    if (!parsed) continue;
    const dedupeKey = `${parsed.provider}:${parsed.trxId}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    results.push(parsed);
  }
  return results;
}

export function matchPaymentWithStatement(
  payment: { method: string; trxId: string; amount: number },
  entry: { provider: MfsProvider; trxId: string; amount: number }
): boolean {
  if (payment.method !== entry.provider) return false;
  if (normalizeTrxId(payment.trxId) !== normalizeTrxId(entry.trxId)) return false;
  // Require received amount to cover at least the payable amount (exact or overpayment allowed)
  return Math.round(entry.amount) >= Math.round(payment.amount);
}

export function buildMfsUssdInstruction(
  provider: MfsProvider,
  merchantNumber: string,
  amount: number,
  reference: string
): string {
  const cleanNum = merchantNumber || 'অফিস নম্বর';
  if (provider === 'bKash') {
    return `*247# ডায়াল করে Payment বা Send Money → ${cleanNum} → পরিমাণ: ৳${amount} → রেফারেন্স: ${reference} → PIN দিয়ে নিশ্চিত করুন।`;
  }
  if (provider === 'Nagad') {
    return `*167# ডায়াল করে Merchant Pay বা Send Money → ${cleanNum} → পরিমাণ: ৳${amount} → রেফারেন্স: ${reference} → PIN দিয়ে নিশ্চিত করুন।`;
  }
  return `*322# ডায়াল করে Payment বা Send Money → ${cleanNum} → পরিমাণ: ৳${amount} → রেফারেন্স: ${reference} → PIN দিয়ে নিশ্চিত করুন।`;
}
