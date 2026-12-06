// Best-effort text filter. Not OCR, not a guarantee of secret detection.
const marker = /(?:код\s*(?:для\s*)?(?:входа|подтверждения|авторизации|проверки|доступа)|одноразов\w*\s*(?:код|парол)|никому\s+не\s+сообщайте|verification\s*code|security\s*code|login\s*code|one[- ]time\s*(?:code|password)|\bOTP\b|\b2FA\b)/iu;
export function containsConfidential(value: unknown): boolean {
  const pending: unknown[] = [value];
  const seen = new WeakSet<object>();
  while (pending.length) {
    const item = pending.pop();
    if (typeof item === 'string') {
      if (marker.test(item.normalize('NFKC')) || /^\s*\d{4,8}\s*$/.test(item)) return true;
    } else if (item && typeof item === 'object' && !seen.has(item)) {
      seen.add(item);
      for (const [key, val] of Object.entries(item)) {
        // Ignore numeric identifiers; examine content, captions, nested quotes and attachments.
        if (!/^(?:id|chatId|messageId|sender|time|cid|fileId|userId)$/i.test(key)) pending.push(val);
      }
    }
  }
  return false;
}
