/**
 * Small, dependency-free helpers for the Super Admin dashboard charts.
 * Kept pure so they can be unit tested without a browser.
 */

export type TrendPoint = { day: string; value: number };

/** Clean axis ticks from 0 to a rounded maximum (1, 2, 2.5 or 5 × 10^n steps). */
export function niceTicks(max: number, count = 4): number[] {
	if (!Number.isFinite(max) || max <= 0) return [0, 1];
	const raw = max / count;
	const mag = 10 ** Math.floor(Math.log10(raw));
	const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? 10 * mag;
	const whole = step < 1 ? Math.max(1, Math.round(step)) : step;
	const top = Math.ceil(max / whole) * whole;
	const ticks: number[] = [];
	for (let v = 0; v <= top + whole / 2; v += whole) ticks.push(Math.round(v * 100) / 100);
	return ticks;
}

/** Signed change against the previous period; null when there is nothing to compare. */
export function periodChange(
	current: number,
	previous: number
): { pct: number | null; direction: 'up' | 'down' | 'flat' } {
	if (current === previous) return { pct: current === 0 ? null : 0, direction: 'flat' };
	if (previous === 0) return { pct: null, direction: current > 0 ? 'up' : 'down' };
	const pct = Math.round(((current - previous) / previous) * 100);
	return { pct, direction: current > previous ? 'up' : 'down' };
}

/** "1,284", "12.9K", "4.2M" — compact only once the number is large. */
export function compactNumber(n: number): string {
	if (Math.abs(n) < 10_000) return Math.round(n).toLocaleString('en-US');
	if (Math.abs(n) < 1_000_000) return `${(n / 1000).toFixed(n < 100_000 ? 1 : 0)}K`;
	return `${(n / 1_000_000).toFixed(1)}M`;
}

/** SVG path for a line through the points, scaled into a w × h box. */
export function linePath(values: number[], w: number, h: number, max: number): string {
	if (values.length === 0) return '';
	const top = max > 0 ? max : 1;
	const stepX = values.length > 1 ? w / (values.length - 1) : 0;
	return values
		.map((v, i) => {
			const x = values.length > 1 ? i * stepX : w / 2;
			const y = h - (Math.max(0, v) / top) * h;
			return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
		})
		.join(' ');
}

/** Closed area under the same line, down to the baseline. */
export function areaPath(values: number[], w: number, h: number, max: number): string {
	const line = linePath(values, w, h, max);
	if (!line) return '';
	const lastX = values.length > 1 ? w : w / 2;
	const firstX = values.length > 1 ? 0 : w / 2;
	return `${line} L${lastX.toFixed(1)},${h} L${firstX.toFixed(1)},${h} Z`;
}

export type StatusGroup = 'live' | 'review' | 'draft' | 'finished' | 'stopped';

export const STATUS_GROUPS: { key: StatusGroup; label: string; color: string }[] = [
	{ key: 'live', label: 'Live', color: '#0a9a92' },
	{ key: 'review', label: 'Waiting for review', color: '#d08a12' },
	{ key: 'draft', label: 'Drafts', color: '#5269b8' },
	{ key: 'finished', label: 'Finished', color: '#c0567a' },
	{ key: 'stopped', label: 'Paused or stopped', color: '#8c9997' }
];

const GROUP_OF: Record<string, StatusGroup> = {
	active: 'live',
	submitted: 'review',
	under_review: 'review',
	draft: 'draft',
	goal_met: 'finished',
	expired: 'finished',
	closed: 'finished',
	paused: 'stopped',
	rejected: 'stopped',
	withdrawn: 'stopped'
};

/** Fold raw campaign statuses into the five groups the dashboard shows, in fixed order. */
export function groupStatuses(
	rows: { status: string; count: number }[]
): { key: StatusGroup; label: string; color: string; count: number }[] {
	const totals = new Map<StatusGroup, number>();
	for (const row of rows) {
		const key = GROUP_OF[row.status] ?? 'stopped';
		totals.set(key, (totals.get(key) ?? 0) + row.count);
	}
	return STATUS_GROUPS.map((g) => ({ ...g, count: totals.get(g.key) ?? 0 }));
}

/** Share of the previous step that made it to this one, as a whole percent. */
export function stepRate(value: number, previous: number): number | null {
	if (previous <= 0) return null;
	return Math.round((value / previous) * 100);
}

/** "Dec 23" in Nassau terms; the days arrive as plain ISO dates. */
export function dayLabel(iso: string): string {
	const [y, m, d] = iso.split('-').map(Number);
	if (!y || !m || !d) return iso;
	return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-US', {
		month: 'short',
		day: 'numeric',
		timeZone: 'UTC'
	});
}
