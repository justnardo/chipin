import type { SupabaseClient } from '@supabase/supabase-js';

export type AdminPlatformTotals = {
	totalUsers: number;
	newUsers7d: number;
	totalCampaigns: number;
	activeCampaigns: number;
	pendingReviewCampaigns: number;
	completedCampaigns: number;
	totalConfirmedCents: number;
	totalReportedCents: number;
	totalReports: number;
	pendingReports: number;
	confirmedReports: number;
	totalViews: number;
	totalShares: number;
};

export type AdminIslandRow = {
	island: string;
	campaigns: number;
	confirmedCents: number;
};

export type AdminCategoryRow = {
	category: string;
	campaigns: number;
	confirmedCents: number;
};

export type AdminSignupRow = {
	id: string;
	email: string;
	displayName: string;
	createdAt: string;
};

export type AdminRecentCampaignRow = {
	id: string;
	slug: string;
	title: string;
	hostName: string;
	status: string;
	goalCents: number;
	attestedCents: number;
	island: string;
	createdAt: string;
};

export type AdminRecentReportRow = {
	id: string;
	campaignSlug: string;
	campaignTitle: string;
	donorName: string;
	reportedCents: number;
	status: string;
	createdAt: string;
};

export type AdminPlatformOverview = {
	totals: AdminPlatformTotals;
	byIsland: AdminIslandRow[];
	byCategory: AdminCategoryRow[];
	recentSignups: AdminSignupRow[];
	recentCampaigns: AdminRecentCampaignRow[];
	recentReports: AdminRecentReportRow[];
};

const EMPTY_TOTALS: AdminPlatformTotals = {
	totalUsers: 0,
	newUsers7d: 0,
	totalCampaigns: 0,
	activeCampaigns: 0,
	pendingReviewCampaigns: 0,
	completedCampaigns: 0,
	totalConfirmedCents: 0,
	totalReportedCents: 0,
	totalReports: 0,
	pendingReports: 0,
	confirmedReports: 0,
	totalViews: 0,
	totalShares: 0
};

export async function fetchAdminPlatformOverview(
	db: SupabaseClient
): Promise<{ data: AdminPlatformOverview | null; error: string }> {
	const { data, error } = await db.rpc('admin_platform_overview');
	if (error || !data || typeof data !== 'object') {
		return {
			data: null,
			error: error?.message || 'Platform analytics RPC is not available yet.'
		};
	}

	const raw = data as Partial<AdminPlatformOverview>;
	return {
		data: {
			totals: { ...EMPTY_TOTALS, ...(raw.totals ?? {}) },
			byIsland: Array.isArray(raw.byIsland) ? raw.byIsland : [],
			byCategory: Array.isArray(raw.byCategory) ? raw.byCategory : [],
			recentSignups: Array.isArray(raw.recentSignups) ? raw.recentSignups : [],
			recentCampaigns: Array.isArray(raw.recentCampaigns) ? raw.recentCampaigns : [],
			recentReports: Array.isArray(raw.recentReports) ? raw.recentReports : []
		},
		error: ''
	};
}

export type AdminTrendDay = {
	day: string;
	signups: number;
	campaigns: number;
	published: number;
	reports: number;
	reportedCents: number;
	views: number;
	shares: number;
	follows: number;
};

export type AdminPlatformTrends = {
	days: number;
	from: string;
	to: string;
	series: AdminTrendDay[];
	previous: {
		signups: number;
		campaigns: number;
		reports: number;
		reportedCents: number;
		views: number;
		shares: number;
	};
	funnel: { views: number; shares: number; reports: number; confirmed: number };
	statusBreakdown: { status: string; count: number }[];
	people: {
		activeAccounts7d: number;
		hosts: number;
		hostsWithCampaign: number;
		confirmedFollowers: number;
	};
};

const num = (v: unknown): number =>
	typeof v === 'number' && Number.isFinite(v) ? v : Number(v) || 0;

/** Daily activity for the dashboard charts. Owner + authenticator session only (enforced in SQL). */
export async function fetchAdminPlatformTrends(
	db: SupabaseClient,
	days: number
): Promise<{ data: AdminPlatformTrends | null; error: string }> {
	const { data, error } = await db.rpc('admin_platform_trends', { p_days: days });
	if (error || !data || typeof data !== 'object') {
		return { data: null, error: error?.message || 'Trends are not available yet.' };
	}
	const raw = data as Partial<AdminPlatformTrends>;
	const series = Array.isArray(raw.series) ? raw.series : [];
	const prev = (raw.previous ?? {}) as Partial<AdminPlatformTrends['previous']>;
	const funnel = (raw.funnel ?? {}) as Partial<AdminPlatformTrends['funnel']>;
	const people = (raw.people ?? {}) as Partial<AdminPlatformTrends['people']>;
	return {
		data: {
			days: num(raw.days) || days,
			from: String(raw.from ?? ''),
			to: String(raw.to ?? ''),
			series: series.map((d) => ({
				day: String(d.day),
				signups: num(d.signups),
				campaigns: num(d.campaigns),
				published: num(d.published),
				reports: num(d.reports),
				reportedCents: num(d.reportedCents),
				views: num(d.views),
				shares: num(d.shares),
				follows: num(d.follows)
			})),
			previous: {
				signups: num(prev.signups),
				campaigns: num(prev.campaigns),
				reports: num(prev.reports),
				reportedCents: num(prev.reportedCents),
				views: num(prev.views),
				shares: num(prev.shares)
			},
			funnel: {
				views: num(funnel.views),
				shares: num(funnel.shares),
				reports: num(funnel.reports),
				confirmed: num(funnel.confirmed)
			},
			statusBreakdown: Array.isArray(raw.statusBreakdown)
				? raw.statusBreakdown.map((s) => ({ status: String(s.status), count: num(s.count) }))
				: [],
			people: {
				activeAccounts7d: num(people.activeAccounts7d),
				hosts: num(people.hosts),
				hostsWithCampaign: num(people.hostsWithCampaign),
				confirmedFollowers: num(people.confirmedFollowers)
			}
		},
		error: ''
	};
}
