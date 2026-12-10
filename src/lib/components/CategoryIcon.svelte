<script lang="ts">
	/** Line icon for a fundraiser category, drawn from the shared category list. */
	import { categoryInfo } from '#lib/categories.ts';

	let { category, size = 24 }: { category: string; size?: number } = $props();

	const info = $derived(categoryInfo(category));
	// Each icon is several sub-paths separated by " M"; one <path> draws them all.
</script>

<svg
	class="category-icon"
	viewBox="0 0 24 24"
	width={size}
	height={size}
	aria-hidden="true"
	focusable="false"
>
	<path d={info.icon} />
</svg>

<style>
	.category-icon {
		flex: none;
		fill: none;
		stroke: currentColor;
		stroke-width: 1.7;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
</style>
