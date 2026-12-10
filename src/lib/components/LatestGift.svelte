<script lang="ts">
	/**
	 * "Keisha M. chipped in $100 · 2 hours ago", in the money card.
	 *
	 * The newest gift slides in with a live dot, then the line rotates through
	 * the last few gifts so a page that is moving looks like it. With reduced
	 * motion it shows the newest gift and stays put. With no gifts yet, it
	 * invites the first one.
	 *
	 * Screen readers get one plain sentence about the newest gift rather than a
	 * live region that would announce every rotation.
	 */
	import { fly } from 'svelte/transition';
	import Avatar from '#lib/components/Avatar.svelte';
	import { isAnonymous } from '#lib/avatar.ts';

	type Gift = { name: string; amount: number; when: string };

	let { gifts }: { gifts: Gift[] } = $props();

	let index = $state(0);
	let paused = $state(false);
	let reduce = $state(false);

	$effect(() => {
		if (typeof matchMedia !== 'function') return;
		const q = matchMedia('(prefers-reduced-motion: reduce)');
		reduce = q.matches;
		const onChange = () => (reduce = q.matches);
		q.addEventListener('change', onChange);
		return () => q.removeEventListener('change', onChange);
	});

	// A new list starts from its newest gift.
	$effect(() => {
		void gifts;
		index = 0;
	});

	$effect(() => {
		const n = gifts.length;
		if (n < 2 || reduce || paused) return;
		const timer = setInterval(() => (index = (index + 1) % n), 4500);
		return () => clearInterval(timer);
	});

	const money = new Intl.NumberFormat('en-BS', {
		style: 'currency',
		currency: 'BSD',
		maximumFractionDigits: 0
	});

	const label = (g: Gift) => (isAnonymous(g.name) ? 'A neighbour' : g.name);
	const current = $derived(gifts[index] ?? null);
</script>

{#if gifts.length === 0}
	<p class="latest first">
		<span class="coin" aria-hidden="true"></span>
		<span><strong>Be the first to chip in.</strong> Every big total starts with one gift.</span>
	</p>
{:else}
	<p class="visually-hidden">
		Latest gift: {label(gifts[0])} chipped in {money.format(gifts[0].amount)}, {gifts[0].when}.
	</p>
	<div
		class="latest"
		aria-hidden="true"
		role="presentation"
		onmouseenter={() => (paused = true)}
		onmouseleave={() => (paused = false)}
	>
		<span class="pulse"></span>
		{#key index}
			{#if current}
				<span
					class="gift"
					in:fly={{ y: reduce ? 0 : 14, duration: reduce ? 0 : 380 }}
					out:fly={{ y: reduce ? 0 : -14, duration: reduce ? 0 : 240 }}
				>
					<Avatar name={current.name} size={28} surface="var(--aqua-tint)" />
					<span class="text">
						<strong>{label(current)}</strong> chipped in
						<strong class="amount">{money.format(current.amount)}</strong>
						<span class="when">· {current.when}</span>
					</span>
				</span>
			{/if}
		{/key}
	</div>
{/if}

<style>
	.latest {
		position: relative;
		display: flex;
		min-width: 0;
		min-height: 48px;
		align-items: center;
		gap: 10px;
		margin: 0 0 var(--space-4);
		padding: var(--space-2) var(--space-3);
		overflow: hidden;
		border-radius: var(--radius-md);
		background: var(--aqua-tint);
		font-size: var(--text-sm);
	}

	.gift {
		display: flex;
		min-width: 0;
		flex: 1;
		align-items: center;
		gap: var(--space-2);
	}

	/* Rotations overlap while one leaves and the next arrives. */
	.gift:not(:last-child) {
		position: absolute;
		left: 34px;
		right: var(--space-3);
	}

	/* Up to two lines on a narrow phone, so "2 hours ago" is never cut off. */
	.text {
		display: -webkit-box;
		overflow: hidden;
		line-height: 1.35;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
	}

	.amount {
		color: var(--aqua-deep);
	}

	.when {
		color: var(--ink-60);
	}

	/* A live dot: "this is happening now". */
	.pulse {
		position: relative;
		width: 10px;
		height: 10px;
		flex: none;
		border-radius: 50%;
		background: var(--gold);
	}

	.pulse::after {
		position: absolute;
		inset: 0;
		border-radius: 50%;
		background: var(--gold);
		content: '';
		animation: ping 1.8s var(--ease) infinite;
	}

	@keyframes ping {
		from {
			opacity: 0.7;
			transform: scale(1);
		}
		to {
			opacity: 0;
			transform: scale(2.6);
		}
	}

	.first {
		gap: var(--space-3);
		color: var(--ink);
		background: var(--gold-tint);
		line-height: 1.4;
	}

	.coin {
		width: 26px;
		height: 26px;
		flex: none;
		border-radius: 50%;
		background: radial-gradient(circle at 35% 30%, #ffd66b, var(--gold) 60%, var(--gold-deep));
		animation: drop 700ms var(--ease) both;
	}

	@keyframes drop {
		from {
			opacity: 0;
			transform: translateY(-14px) rotate(-30deg);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.pulse::after,
		.coin {
			animation: none;
		}
	}
</style>
