<script lang="ts">
	import * as Chat from '$lib/components/ui/chat';

	interface ChatMessage {
		id: string | number;
		room_id: string;
		user_id: string;
		username: string;
		message: string;
		created_at: number;
	}

	interface Props {
		messages: ChatMessage[];
		currentUserId: string;
		currentUsername: string;
		isCreating: boolean;
	}

	let { messages, currentUserId, currentUsername, isCreating }: Props = $props();

	function getInitials(name: string): string {
		return name
			.split(' ')
			.map((n) => n[0])
			.join('')
			.toUpperCase()
			.slice(0, 2);
	}
</script>

<Chat.List>
	{#each messages as msg (msg.id)}
		<Chat.Bubble variant={msg.user_id === currentUserId ? 'sent' : 'received'}>
			{#if msg.user_id !== currentUserId}
				<div
					class="flex size-8 shrink-0 select-none items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground"
				>
					{getInitials(msg.username)}
				</div>
			{/if}

			<Chat.BubbleMessage>
				{#if msg.user_id !== currentUserId}
					<div class="mb-1 text-xs font-semibold opacity-70">
						{msg.username}
					</div>
				{/if}
				<div class="whitespace-pre-wrap break-words">
					{msg.message}
				</div>
				<div class="mt-1 text-xs opacity-50">
					{new Date(msg.created_at * 1000).toLocaleTimeString()}
				</div>
			</Chat.BubbleMessage>

			{#if msg.user_id === currentUserId}
				<div
					class="flex size-8 shrink-0 select-none items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground"
				>
					{getInitials(currentUsername)}
				</div>
			{/if}
		</Chat.Bubble>
	{/each}

	{#if isCreating}
		<Chat.Bubble variant="sent">
			<Chat.BubbleMessage typing={true} />
			<div
				class="flex size-8 shrink-0 select-none items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground"
			>
				{getInitials(currentUsername)}
			</div>
		</Chat.Bubble>
	{/if}
</Chat.List>
