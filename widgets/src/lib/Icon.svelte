<script lang="ts">
	import icons, { type IconName } from './icons.ts';
	let { name, size = 20 }: { name: IconName; size?: number } = $props();
</script>

<svg viewBox="0 -960 960 960" width={size} height={size} fill="currentColor" aria-hidden="true"><path d={icons[name]} /></svg>
