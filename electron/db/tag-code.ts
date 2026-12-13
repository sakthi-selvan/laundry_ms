/**
 * Tag codes are the short numbers written or printed on garment tags, so staff and customers can
 * name an order out loud ("order 1047"). They are 4 digits, issued in sequence from 1001 to 9999 and
 * then wrapped back to 1001. A code still on an open order (not collected or cancelled) is never
 * reissued, so two orders on the shop floor can never share a tag.
 */
export const TAG_CODE_MIN = 1001;
export const TAG_CODE_MAX = 9999;

export function nextTagCode(lastIssued: string | null | undefined, isOpen: (code: string) => boolean): string {
  const last = Number(lastIssued);
  let candidate = Number.isInteger(last) && last >= TAG_CODE_MIN && last <= TAG_CODE_MAX ? last : TAG_CODE_MIN - 1;
  for (let tries = 0; tries <= TAG_CODE_MAX - TAG_CODE_MIN; tries++) {
    candidate = candidate >= TAG_CODE_MAX ? TAG_CODE_MIN : candidate + 1;
    const code = String(candidate);
    if (!isOpen(code)) return code;
  }
  throw new Error('Every tag code from 1001 to 9999 is on an open order. Mark collected orders as Collected to free their codes.');
}
