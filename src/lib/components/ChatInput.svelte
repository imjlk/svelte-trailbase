<script lang="ts">
	import { Button } from '$lib/components/ui/button';
	import { Input } from '$lib/components/ui/input';

	interface Props {
		isLoading: boolean;
		onSend: (message: string) => void;
	}

	let { isLoading, onSend }: Props = $props();

	let messageInput = $state('');

	function handleSubmit(e: Event) {
		e.preventDefault();
		if (!messageInput.trim()) return;

		const messageText = messageInput.trim();
		messageInput = '';
		onSend(messageText);
	}

	function handleKeyPress(e: KeyboardEvent) {
		if (e.key === 'Enter' && !e.shiftKey) {
			e.preventDefault();
			handleSubmit(e);
		}
	}
</script>

<div class="border-t p-4">
	<form class="flex gap-2" onsubmit={handleSubmit}>
		<Input
			bind:value={messageInput}
			placeholder="Type a message..."
			disabled={isLoading}
			onkeypress={handleKeyPress}
			class="flex-1"
		/>
		<Button type="submit" disabled={isLoading || !messageInput.trim()}> Send </Button>
	</form>
</div>
