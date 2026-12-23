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
