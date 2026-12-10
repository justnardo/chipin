<script lang="ts">
	/**
	 * Lightweight, zero-dependency Bahamian confetti burst overlay.
	 *
	 * Fires on campaign launch and donor completion, supports replay via `burst`,
	 * respects `prefers-reduced-motion`, and tears down cleanly when finished.
	 */
	import { browser } from '$app/environment';
	import {
		createConfettiParticles,
		type CelebrationVariant,
		type ConfettiParticle
	} from '$lib/celebration';

	let {
		active = false,
		burst = 0,
		variant = 'launch'
	}: {
		active?: boolean;
		/** Increment to fire another celebratory burst on demand. */
		burst?: number;
		variant?: CelebrationVariant;
	} = $props();

	let canvasEl = $state<HTMLCanvasElement | null>(null);

	$effect(() => {
		if (!browser || !active) return;
		// Track `burst` so incrementing it cleanly fires another round.
		void burst;

		if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

		const canvas = canvasEl;
		if (!canvas) return;
		const ctx = canvas.getContext('2d');
		if (!ctx) return;

		let width = window.innerWidth;
		let height = window.innerHeight;
		let dpr = Math.min(window.devicePixelRatio || 1, 2);

		function resize() {
			if (!canvas || !ctx) return;
			width = window.innerWidth;
			height = window.innerHeight;
			dpr = Math.min(window.devicePixelRatio || 1, 2);
			canvas.width = Math.round(width * dpr);
			canvas.height = Math.round(height * dpr);
			ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		}

		resize();
		window.addEventListener('resize', resize);

		const particles: ConfettiParticle[] = createConfettiParticles(width, height, variant);
		let rafId = 0;

		function frame() {
			if (!ctx) return;
			ctx.clearRect(0, 0, width, height);

			let alive = 0;
			for (const p of particles) {
				p.life += 1;
				if (p.life >= p.maxLife || p.y > height + 40) continue;
				alive += 1;

				p.x += p.vx + Math.sin(p.wobble) * 0.85;
				p.y += p.vy;
				p.vx *= 0.992;
				p.vy = p.vy * 0.992 + 0.24; // smooth gravity
				p.rotation += p.vRot;
				p.wobble += p.wobbleSpeed;

				const progress = p.life / p.maxLife;
				const alpha = progress > 0.7 ? Math.max(0, 1 - (progress - 0.7) / 0.3) : 1;

				ctx.save();
				ctx.globalAlpha = alpha;
				ctx.translate(p.x, p.y);
				ctx.rotate(p.rotation);
				ctx.fillStyle = p.color;

				if (p.shape === 'ribbon') {
					const flutter = Math.max(0.25, Math.abs(Math.cos(p.wobble)));
					ctx.fillRect(
						-p.size * 0.65,
						-p.size * 0.35 * flutter,
						p.size * 1.3,
						p.size * 0.7 * flutter
					);
				} else if (p.shape === 'circle') {
					ctx.beginPath();
					ctx.arc(0, 0, p.size * 0.42, 0, Math.PI * 2);
					ctx.fill();
				} else {
					const s = p.size * 0.55;
					ctx.beginPath();
					ctx.moveTo(0, -s);
					ctx.lineTo(s * 0.72, 0);
					ctx.lineTo(0, s);
					ctx.lineTo(-s * 0.72, 0);
					ctx.closePath();
					ctx.fill();
				}
				ctx.restore();
			}

			if (alive > 0) {
				rafId = window.requestAnimationFrame(frame);
			} else {
				ctx.clearRect(0, 0, width, height);
			}
		}

		rafId = window.requestAnimationFrame(frame);

		return () => {
			window.cancelAnimationFrame(rafId);
			window.removeEventListener('resize', resize);
			ctx.clearRect(0, 0, width, height);
		};
	});
</script>

{#if active}
	<canvas bind:this={canvasEl} class="celebration-canvas" aria-hidden="true"></canvas>
{/if}

<style>
	.celebration-canvas {
		position: fixed;
		inset: 0;
		width: 100%;
		height: 100%;
		pointer-events: none;
		z-index: 95;
	}
</style>
