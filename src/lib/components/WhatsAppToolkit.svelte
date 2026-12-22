<script lang="ts">
	/**
	 * The host's WhatsApp kit: a ready-to-send message with the bank details
	 * and link (for groups and family chats), and a Status image of today's
	 * progress. Free: plain WhatsApp links and a picture drawn in the browser.
	 */
	import { browser } from '$app/env';
	import { resolve } from '$app/paths';
	import CampaignFlyerButton from '#lib/components/CampaignFlyerButton.svelte';
	import StatusImageButton from '#lib/components/StatusImageButton.svelte';
	import { deadlineLabel } from '#lib/deadline.ts';
	import { getBank } from '#lib/prototype/banks.ts';
	import { formatGoal, type ReceivingAccount } from '#lib/prototype/campaigns.ts';
	import { absoluteUrl, hostWhatsAppMessage, whatsappHref } from '#lib/share.ts';

	let {
		campaign,
		onshare
	}: {
		campaign: {
			slug: string;
			title: string;
			hostName: string;
			location?: string;
			coverImage: string;
			goalCents: number;
			attestedCents: number;
			endsAt?: string;
			receivingAccounts: ReceivingAccount[];
		};
		onshare?: () => void;
	} = $props();

	const url = $derived(
		absoluteUrl(
			resolve('/c/[slug]', { slug: campaign.slug }),
			browser ? window.location.origin : 'https://chipin242.com'
		)
	);

	const message = $derived(
		hostWhatsAppMessage({
			title: campaign.title,
			raised: formatGoal(campaign.attestedCents).replace(/^BSD /, ''),
			goal: formatGoal(campaign.goalCents).replace(/^BSD /, ''),
			deadline: deadlineLabel(campaign.endsAt),
			percent: campaign.goalCents > 0 ? (campaign.attestedCents / campaign.goalCents) * 100 : 0,
			accounts: campaign.receivingAccounts.map((a) => ({
				bankName: getBank(a.bankId)?.shortName ?? 'Bank',
				accountName: a.accountName,
				accountNumber: a.accountNumber,
				branch: a.branch,
				handle: a.handle
			})),
			url
		})
	);

	let copied = $state(false);
	async function copy() {
		onshare?.();
		try {
			await navigator.clipboard.writeText(message);
			copied = true;
			setTimeout(() => (copied = false), 2000);
		} catch {
			copied = false;
		}
	}
</script>

<section class="card kit" aria-labelledby="kit-heading">
	<p class="eyebrow">WhatsApp &amp; community kit</p>
	<h2 id="kit-heading">Share it where your people are</h2>

	<div class="block">
		<h3>A message for your groups</h3>
		<p class="hint">
			Your bank details and link in one message. Forward it to family, church and work groups.
		</p>
		<pre class="preview">{message}</pre>
		<div class="actions">
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- external WhatsApp link -->
			<a
				class="primary"
				href={whatsappHref('', message)}
				target="_blank"
				rel="noopener noreferrer"
				onclick={() => onshare?.()}
			>
				Send on WhatsApp
			</a>
			<button type="button" class="ghost" onclick={copy}
				>{copied ? 'Copied' : 'Copy message'}</button
			>
		</div>
	</div>

	<div class="block">
		<h3>WhatsApp Status &amp; IG Story card</h3>
		<p class="hint">
			A 9:16 vertical progress card with your cover photo, live total, and scannable QR code. Post a
			fresh one as milestones roll in.
		</p>
		<StatusImageButton
			fileName={`chipin-${campaign.slug}-story.png`}
			input={() => ({
				title: campaign.title,
				hostName: campaign.hostName,
				location: campaign.location,
				coverImage: campaign.coverImage,
				raisedCents: campaign.attestedCents,
				goalCents: campaign.goalCents,
				deadline: deadlineLabel(campaign.endsAt),
				link: url
			})}
		/>
	</div>

	<div class="block">
		<h3>A printable QR code flyer</h3>
		<p class="hint">
			Download an A4 poster with a scannable QR code for church bulletins, shops, offices, or
			community boards.
		</p>
		<CampaignFlyerButton
			fileName={`chipin-${campaign.slug}-flyer.png`}
			input={() => ({
				title: campaign.title,
				hostName: campaign.hostName,
				location: campaign.location,
				coverImage: campaign.coverImage,
				goalCents: campaign.goalCents,
				link: url
			})}
		/>
	</div>
</section>

<style>
	.kit {
		display: grid;
		gap: var(--space-5);
		padding: var(--space-5);
		border-radius: var(--radius-lg);
	}

	.kit h2 {
		margin: 0;
	}

	.eyebrow {
		margin: 0;
	}

	.block {
		display: grid;
		gap: var(--space-2);
	}

	.block + .block {
		padding-top: var(--space-5);
		border-top: 1px solid var(--line);
	}

	h3 {
		margin: 0;
		font-size: var(--text-md);
	}

	.hint {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
	}

	/* Looks like a WhatsApp bubble, so the host knows what people will see. */
	.preview {
		max-height: 240px;
		margin: var(--space-2) 0 0;
		padding: var(--space-3) var(--space-4);
		overflow: auto;
		border-radius: 4px 14px 14px 14px;
		background: #e4f1e9;
		font-family: var(--font-body);
		font-size: var(--text-sm);
		line-height: 1.5;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-3);
		margin-top: var(--space-2);
	}
</style>
