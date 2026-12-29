export interface ReturnLinkInput {
  sealedToday: boolean;
  yesterdaySealed: boolean;
  anyEarlierSeal: boolean;
}

/**
 * Show the quiet reminder link on arrival only when the reader is returning
 * after a missed day: unsealed today, unsealed yesterday, with at least one
 * earlier seal on record.
 */
export function showReturnLink({ sealedToday, yesterdaySealed, anyEarlierSeal }: ReturnLinkInput): boolean {
  return !sealedToday && !yesterdaySealed && anyEarlierSeal;
}
