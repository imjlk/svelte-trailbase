<script lang="ts">
	import { UseAutoScroll } from '$lib/hooks/use-auto-scroll.svelte';
	import ChatHeader from './ChatHeader.svelte';
	import ChatMessageList from './ChatMessageList.svelte';
	import ChatInput from './ChatInput.svelte';

	interface ChatMessage {
		id: string | number;
		room_id: string;
		user_id: string;
		username: string;
		message: string;
		created_at: number;
	}

	interface Props {
		roomId: string;
		username: string;
		userId: string;
		messages: ChatMessage[];
		isLoading: boolean;
		isCreating: boolean;
		isSubscribed: boolean;
		status: string;
		verbose?: boolean;
		onSendMessage: (message: string) => void;
	}

	let {
		roomId,
		username,
		userId,
		messages,
		isLoading,
		isCreating,
		isSubscribed,
		status,
		verbose = false,
		onSendMessage
	}: Props = $props();

	const autoScroll = new UseAutoScroll();
</script>

<div class="flex h-full flex-col">
	<ChatHeader {roomId} messageCount={messages.length} {status} {isSubscribed} {verbose} />

	<div class="flex-1 overflow-y-auto" bind:this={autoScroll.ref}>
		{#if verbose}
			<div class="p-2 bg-yellow-100 text-xs">
				Debug: {messages.length} records loaded
				{#if messages.length > 0}
					| First ID: {messages[0].id}
				{/if}
			</div>
		{/if}
		<ChatMessageList {messages} currentUserId={userId} currentUsername={username} {isCreating} />
	</div>

	<ChatInput {isLoading} onSend={onSendMessage} />
</div>
