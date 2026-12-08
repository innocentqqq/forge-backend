/**
 * Pure-TypeScript Thailand PromptPay EMVCo QR payload generator (no external keys needed).
 * Implements Bank of Thailand EMVCo Merchant-Presented QR specification with CRC-16/CCITT-FALSE.
 */

function tlv(id: string, value: string): string {
  const length = String(value.length).padStart(2, '0');
  return `${id}${length}${value}`;
}

/** Normalize a Thai phone number (+66812345678 / 081-234-5678) into PromptPay 0066xxxxxxxxx format. */
export function normalizePromptPayPhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 10 && digits.startsWith('0')) {
    return `0066${digits.slice(1)}`;
  }
  if (digits.length === 11 && digits.startsWith('66')) {
    return `00${digits}`;
  }
  if (digits.length === 13 && digits.startsWith('0066')) {
    return digits;
  }
  return null;
}

/** Standard EMVCo CRC-16/CCITT-FALSE (poly 0x1021, init 0xFFFF). */
export function crc16Ccitt(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i += 1) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit += 1) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

/**
 * Generates an EMVCo-compliant PromptPay QR payload string for a Thai mobile number
 * and optional THB amount. Returns null if the phone number is not a valid Thai mobile number.
 */
export function buildPromptPayPayload(phone: string, amountThb?: number): string | null {
  const target = normalizePromptPayPhone(phone);
  if (!target) return null;

  const merchantAccount = tlv('00', 'A000000677010111') + tlv('01', target);
  const hasAmount = typeof amountThb === 'number' && Number.isFinite(amountThb) && amountThb > 0;

  const body = [
    tlv('00', '01'), // Payload Format Indicator
    tlv('01', hasAmount ? '12' : '11'), // Dynamic (with amount) vs Static
    tlv('29', merchantAccount), // PromptPay Merchant Account Info
    tlv('58', 'TH'), // Country Code
    tlv('53', '764'), // Currency: THB
    ...(hasAmount ? [tlv('54', amountThb.toFixed(2))] : []),
  ].join('');

  const withCrcHeader = `${body}6304`;
  return `${withCrcHeader}${crc16Ccitt(withCrcHeader)}`;
}
