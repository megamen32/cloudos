<script lang="ts">
	import { create_interval } from '🍎/state/interval.svelte';

	const time = create_interval(1000);
	const date = $derived(new Date(time.value));
	const clock = new Intl.DateTimeFormat('ru', { hour: '2-digit', minute: '2-digit' });
</script>

<time datetime={date.toISOString()}>{clock.format(date)}</time>
