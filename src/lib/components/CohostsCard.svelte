<script lang="ts">
	/**
	 * Host tools: who runs this campaign. The owner invites co-hosts with a
	 * one-time link (send it on WhatsApp) and can remove them. A co-host sees
	 * the team and can leave.
	 */
	import { browser } from '$app/env';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import Avatar from '#lib/components/Avatar.svelte';
	import {
		createCohostInvite,
		currentUserId,
		loadCampaignTeam,
		removeCohost,
		revokeCohostInvites,
		type TeamMember
	} from '#lib/data/index.ts';
	import { absoluteUrl, whatsappHref } from '#lib/share.ts';

	let {
		campaignId,
		campaignTitle,
		isOwner
	}: { campaignId: string; campaignTitle: string; isOwner: boolean } = $props();

	let team = $state<TeamMember[]>([]);
	let me = $state<string | null>(null);
	let link = $state('');
	let busy = $state(false);
	let error = $state('');
	let notice = $state('');
	let copied = $state(false);

	async function load() {
		team = await loadCampaignTeam(campaignId);
		me = await currentUserId();
	}

	$effect(() => {
		if (browser) void load();
	});

	const cohosts = $derived(team.filter((m) => !m.isOwner));

	async function invite() {
		busy = true;
		error = '';
		notice = '';
		const res = await createCohostInvite(campaignId);
		busy = false;
		if (res.error) {
			error = res.error;
			return;
		}
		link = absoluteUrl(
			resolve('/join/[token]', { token: res.value ?? '' }),
			window.location.origin
		);
	}

	async function copy() {
		try {
			await navigator.clipboard.writeText(link);
			copied = true;
			setTimeout(() => (copied = false), 2000);
		} catch {
			copied = false;
		}
	}

	async function remove(member: TeamMember) {
		const leaving = member.userId === me;
		const res = await removeCohost(campaignId, member.userId);
		if (res.error) {
			error = res.error;
			return;
		}
		if (leaving) {
			await goto(resolve('host'));
			return;
		}
		notice = `${member.displayName} is no longer a co-host.`;
		await load();
	}

	async function cancelLinks() {
		const res = await revokeCohostInvites(campaignId);
		if (res.error) {
			error = res.error;
			return;
		}
		link = '';
		notice =
			res.value === 0
				? 'There were no unused links.'
				: 'Unused invite links are cancelled. Anyone who already joined stays.';
	}
</script>

<section class="card team" aria-labelledby="team-heading">
	<p class="eyebrow">Your team</p>
	<h2 id="team-heading">{isOwner ? 'Co-hosts' : 'You’re a co-host'}</h2>
	<p class="hint">
		Co-hosts can confirm gifts, post updates and reply to notes. Only you, the owner, can change the
		bank details, close the campaign or invite and remove co-hosts.
	</p>

	<ul class="members">
		{#each team as m (m.userId)}
			<li>
				<Avatar
					name={m.displayName}
					src={m.avatarUrl}
					kind={m.kind}
					verified={m.verified}
					surface="var(--surface)"
					size={40}
				/>
				<span class="who">
					<strong>{m.displayName}{m.userId === me ? ' (you)' : ''}</strong>
					<span>{m.isOwner ? 'Owner' : 'Co-host'}</span>
				</span>
				{#if !m.isOwner && (isOwner || m.userId === me)}
					<button type="button" class="text-button" onclick={() => remove(m)}>
						{m.userId === me ? 'Leave' : 'Remove'}
					</button>
				{/if}
			</li>
		{/each}
	</ul>

	{#if isOwner}
		{#if link}
			<div class="invite">
				<p class="label">Send this link to one person. It works once, for seven days.</p>
				<code>{link}</code>
				<div class="actions">
					<!-- eslint-disable svelte/no-navigation-without-resolve -- external WhatsApp link -->
					<a
						class="primary"
						href={whatsappHref(
							`Will you help me run "${campaignTitle}" on ChipIn? Tap to join:`,
							link
						)}
						target="_blank"
						rel="noopener noreferrer">Send on WhatsApp</a
					>
					<!-- eslint-enable svelte/no-navigation-without-resolve -->
					<button type="button" class="ghost" onclick={copy}
						>{copied ? 'Copied' : 'Copy link'}</button
					>
				</div>
			</div>
		{:else if cohosts.length < 5}
			<button type="button" class="ghost" onclick={invite} disabled={busy}>
				{busy ? 'Making a link…' : cohosts.length ? 'Invite another co-host' : 'Invite a co-host'}
			</button>
		{:else}
			<p class="hint">You have the most co-hosts a campaign can have (five).</p>
		{/if}
		<button type="button" class="text-button quiet" onclick={cancelLinks}
			>Cancel unused links</button
		>
	{/if}

	{#if error}<p class="error" role="alert">{error}</p>{/if}
	{#if notice}<p class="notice" role="status">{notice}</p>{/if}
</section>

<style>
	.team {
		display: grid;
		gap: var(--space-3);
		padding: var(--space-5);
		border-radius: var(--radius-lg);
	}

	.eyebrow,
	h2 {
		margin: 0;
	}

	.hint {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
	}

	.members {
		display: grid;
		gap: var(--space-2);
		margin: var(--space-2) 0;
		padding: 0;
		list-style: none;
	}

	.members li {
		display: flex;
		align-items: center;
		gap: var(--space-3);
	}

	.who {
		display: grid;
		min-width: 0;
		flex: 1;
	}

	.who span {
		color: var(--ink-60);
		font-size: var(--text-xs);
		font-weight: 600;
	}

	.invite {
		display: grid;
		gap: var(--space-2);
		padding: var(--space-4);
		border-radius: var(--radius-md);
		background: var(--gold-tint);
	}

	.label {
		margin: 0;
		font-size: var(--text-sm);
		font-weight: 600;
	}

	code {
		padding: var(--space-2) var(--space-3);
		border-radius: var(--radius-sm);
		background: var(--surface);
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		overflow-wrap: anywhere;
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-3);
	}

	.text-button {
		justify-self: start;
		min-height: var(--control-md);
		padding: 0;
		border: 0;
		color: var(--aqua-deep);
		background: none;
		font-size: var(--text-sm);
		font-weight: 600;
		cursor: pointer;
	}

	.text-button.quiet {
		color: var(--ink-60);
	}

	.text-button:hover {
		color: var(--ink);
		text-decoration: underline;
		text-decoration-color: var(--gold);
		text-decoration-thickness: 2px;
	}

	.error {
		margin: 0;
		color: var(--status-dispute);
		font-size: var(--text-sm);
	}

	.notice {
		margin: 0;
		color: var(--status-received);
		font-size: var(--text-sm);
		font-weight: 600;
	}
</style>
