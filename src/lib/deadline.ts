/**
 * Campaign end dates and "time ago" labels, on the Nassau calendar.
 *
 * A host picks a day ("give by 24 December"). It ends at the last second of
 * that day in Nassau, wherever the host or donor happens to be.
 */

const DAY = 86_400_000;

/** Offset of America/Nassau from UTC on a given day, e.g. "-05:00". */
function nassauOffset(at: Date): string {
	const part = new Intl.DateTimeFormat('en-US', {
		timeZone: 'America/Nassau',
		timeZoneName: 'longOffset'
	})
		.formatToParts(at)
		.find((p) => p.type === 'timeZoneName')?.value;
	const m = part?.match(/GMT([+-]\d{2}):?(\d{2})?/);
	return m ? `${m[1]}:${m[2] ?? '00'}` : '-05:00';
}

/** "2026-12-24" → the ISO instant of 23:59:59 that day in Nassau. */
export function endOfDayInNassau(day: string): string {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error('Choose a valid date.');
	const offset = nassauOffset(new Date(`${day}T12:00:00Z`));
	return new Date(`${day}T23:59:59${offset}`).toISOString();
}

/** Today's date in Nassau as YYYY-MM-DD, plus an offset in days. */
export function nassauDay(offsetDays = 0, now = new Date()): string {
	const d = new Date(now.getTime() + offsetDays * DAY);
	return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Nassau' }).format(d);
}

/** Whole days left, counting today; 0 once it has ended. */
export function daysLeft(endsAt: string, now = new Date()): number {
	const end = new Date(endsAt).getTime();
	if (Number.isNaN(end) || end <= now.getTime()) return 0;
	return Math.max(1, Math.ceil((end - now.getTime()) / DAY));
}

/** What a card or campaign page says about the end date; '' when there is none. */
export function deadlineLabel(endsAt: string | null | undefined, now = new Date()): string {
	if (!endsAt) return '';
	const end = new Date(endsAt);
	if (Number.isNaN(end.getTime())) return '';
	if (end.getTime() <= now.getTime()) return 'Ended';
	if (nassauDay(0, end) === nassauDay(0, now)) return 'Last day';
	const days = daysLeft(endsAt, now);
	return days === 1 ? '1 day left' : `${days} days left`;
}

/** "Ends 24 Dec" style, for the long form beside the countdown. */
export function endDateText(endsAt: string): string {
	return new Intl.DateTimeFormat('en-BS', {
		timeZone: 'America/Nassau',
		day: 'numeric',
		month: 'short'
	}).format(new Date(endsAt));
}

/** "just now", "5 minutes ago", "2 hours ago", "yesterday", "3 days ago", "12 Nov". */
export function timeAgo(at: string, now = new Date()): string {
	const t = new Date(at).getTime();
	if (Number.isNaN(t)) return '';
	const s = Math.max(0, (now.getTime() - t) / 1000);
	if (s < 60) return 'just now';
	const m = Math.floor(s / 60);
	if (m < 60) return m === 1 ? '1 minute ago' : `${m} minutes ago`;
	const h = Math.floor(m / 60);
	if (h < 24) return h === 1 ? '1 hour ago' : `${h} hours ago`;
	const d = Math.floor(h / 24);
	if (d === 1) return 'yesterday';
	if (d < 7) return `${d} days ago`;
	return new Intl.DateTimeFormat('en-BS', {
		timeZone: 'America/Nassau',
		day: 'numeric',
		month: 'short'
	}).format(new Date(t));
}
