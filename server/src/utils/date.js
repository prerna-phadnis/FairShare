/** Today's date at 00:00 UTC, the same form as the "YYYY-MM-DD" dates the client sends. */
export function startOfTodayUTC(now = new Date()) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}
