// All weekend dates are Korea Standard Time calendar dates in YYYYMMDD form.
const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

function kstParts(now: Date) {
  const kst = new Date(now.getTime() + KST_OFFSET_MS);
  return { kst, weekday: kst.getUTCDay() };
}

function ymd(d: Date) {
  return d.toISOString().slice(0, 10).replaceAll("-", "");
}

export function thisWeekend(now: Date) {
  const { kst, weekday } = kstParts(now);
  // Mon–Fri: upcoming weekend. Sat/Sun: the current weekend.
  const offsetToSaturday = weekday === 0 ? -1 : 6 - weekday;
  const saturday = new Date(kst.getTime() + offsetToSaturday * DAY_MS);
  const sunday = new Date(saturday.getTime() + DAY_MS);
  return { saturday: ymd(saturday), sunday: ymd(sunday) };
}

/** The outing day's date when `now` is a Saturday or Sunday in KST, otherwise null. */
export function outingDay(now: Date) {
  const { kst, weekday } = kstParts(now);
  return weekday === 0 || weekday === 6 ? ymd(kst) : null;
}

export function kstNowParts(now: Date) {
  const { kst } = kstParts(now);
  return { date: ymd(kst), hour: kst.getUTCHours(), minute: kst.getUTCMinutes() };
}

export function previousDate(date: string) {
  const d = new Date(`${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6, 8)}T00:00:00Z`);
  return ymd(new Date(d.getTime() - DAY_MS));
}
