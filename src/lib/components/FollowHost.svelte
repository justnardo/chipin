<script lang="ts">
	/**
	 * "Follow": get an email when this host starts a new campaign.
	 *
	 * No account needed. ChipIn emails a confirmation link first, so nobody can
	 * sign someone else up, and every follower email carries a one-click unfollow.
	 * The answer is the same whether or not the address already follows, so the
	 * form never reveals who follows whom.
	 */
	import Field from '#lib/components/Field.svelte';
	import { followHostByEmail } from '#lib/data/index.ts';

	let {
		hostId,
		hostName,
		variant = 'gold'
	}: { hostId: string; hostName: string; variant?: 'gold' | 'ghost' } = $props();

	let dialog = $state<HTMLDialogElement | null>(null);
	let email = $state('');
	let sending = $state(false);
	let error = $state('');
	let done = $state<'no' | 'check_email' | 'too_many'>('no');

	function openForm() {
		error = '';
		done = 'no';
		dialog?.showModal();
	}

	function close() {
		dialog?.close();
	}

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		if (sending) return;
		sending = true;
		const result = await followHostByEmail(hostId, email);
		sending = false;
		error = result.error;
		if (result.value) done = result.value;
	}

	function onDialogClick(event: MouseEvent) {
		if (event.target === dialog) close();
	}
</script>

<button type="button" class="follow {variant}" onclick={openForm}>
	<svg viewBox="0 0 24 24" aria-hidden="true"
		><path d="M6 9a6 6 0 0 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9Z" /><path
			d="M10 20a2.2 2.2 0 0 0 4 0"
		/></svg
	>
	Follow
</button>

<dialog bind:this={dialog} aria-labelledby="follow-title" onclick={onDialogClick}>
	<div class="sheet">
		{#if done === 'check_email'}
			<span class="big-icon" aria-hidden="true">
				<svg viewBox="0 0 24 24"
					><rect x="3" y="5" width="18" height="14" rx="3" /><path d="m4 7 8 6 8-6" /></svg
				>
			</span>
			<h2 id="follow-title">Check your email</h2>
			<p>
				We sent a link to <strong>{email.trim()}</strong>. Tap it to start following {hostName}. It
				works for 7 days.
			</p>
			<button type="button" class="primary" onclick={close}>Done</button>
		{:else if done === 'too_many'}
			<h2 id="follow-title">Try again tomorrow</h2>
			<p>That address has asked to follow a lot of hosts today.</p>
			<button type="button" class="primary" onclick={close}>OK</button>
		{:else}
			<h2 id="follow-title">Follow {hostName}</h2>
			<p>
				Get one email when {hostName} starts a new campaign. Nothing else, and you can stop any time.
			</p>
			<form onsubmit={submit}>
				<Field label="Your email">
					<input
						type="email"
						bind:value={email}
						autocomplete="email"
						inputmode="email"
						placeholder="name@example.com"
						required
					/>
				</Field>
				{#if error}<p class="error" role="alert">{error}</p>{/if}
				<div class="row">
					<button type="button" class="ghost" onclick={close}>Cancel</button>
					<button type="submit" class="primary" disabled={sending}>
						{sending ? 'Sending…' : 'Follow'}
					</button>
				</div>
			</form>
			<p class="fine">
				Your email is never shown to {hostName} or anyone else.
			</p>
		{/if}
	</div>
</dialog>

<style>
	.follow {
		display: inline-flex;
		min-height: 48px;
		align-items: center;
		gap: 8px;
		padding: 0 22px;
		border: 1.5px solid transparent;
		border-radius: var(--radius-full);
		font: inherit;
		font-weight: 800;
		cursor: pointer;
		transition:
			background-color var(--dur-fast) var(--ease),
			border-color var(--dur-fast) var(--ease),
			color var(--dur-fast) var(--ease);
	}

	.follow svg {
		width: 18px;
		height: 18px;
		fill: none;
		stroke: currentColor;
		stroke-linecap: round;
		stroke-linejoin: round;
		stroke-width: 2;
	}

	.follow.gold {
		color: var(--ink);
		background: var(--gold);
	}

	.follow.gold:hover {
		background: var(--gold-deep);
	}

	.follow.ghost {
		border-color: var(--line);
		color: var(--ink);
		background: var(--surface);
	}

	.follow.ghost:hover {
		border-color: var(--aqua-deep);
		color: var(--aqua-deep);
		background: var(--aqua-tint);
	}

	dialog {
		width: min(420px, calc(100vw - 32px));
		max-width: none;
		padding: 0;
		border: 0;
		border-radius: 24px;
		color: var(--ink);
		background: var(--paper);
		box-shadow: 0 20px 60px rgb(12 27 26 / 35%);
	}

	dialog::backdrop {
		background: rgb(12 27 26 / 55%);
	}

	dialog[open] {
		animation: pop 320ms cubic-bezier(0.16, 1, 0.3, 1);
	}

	@keyframes pop {
		from {
			opacity: 0;
			transform: translateY(12px) scale(0.97);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		dialog[open] {
			animation: none;
		}
	}

	.sheet {
		display: grid;
		gap: var(--space-3);
		padding: 24px 22px 22px;
		text-align: left;
	}

	h2 {
		margin: 0;
		font-size: 1.35rem;
	}

	p {
		margin: 0;
		color: var(--ink-60);
		font-size: var(--text-sm);
		line-height: 1.5;
	}

	form {
		display: grid;
		gap: var(--space-3);
	}

	.row {
		display: flex;
		justify-content: flex-end;
		gap: var(--space-2);
	}

	.error {
		color: var(--status-dispute);
	}

	.fine {
		font-size: var(--text-xs);
	}

	.big-icon {
		display: grid;
		width: 56px;
		height: 56px;
		place-items: center;
		border-radius: 50%;
		background: var(--aqua-tint);
	}

	.big-icon svg {
		width: 28px;
		height: 28px;
		fill: none;
		stroke: var(--aqua-deep);
		stroke-linecap: round;
		stroke-linejoin: round;
		stroke-width: 1.8;
	}
</style>
