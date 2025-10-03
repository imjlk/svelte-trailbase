<script lang="ts">
	interface Props {
		roomId: string;
		messageCount: number;
		status?: string;
		isSubscribed?: boolean;
		verbose?: boolean;
	}

	let { roomId, messageCount, status, isSubscribed, verbose = false }: Props = $props();
</script>

<div class="border-b p-4">
	<h2 class="text-xl font-semibold">#{roomId}</h2>
	<p class="text-sm text-muted-foreground">
		{messageCount} message{messageCount !== 1 ? 's' : ''}
		{#if verbose}
			| Status: {status} | Subscribed: {isSubscribed}
		{/if}
	</p>
</div>
