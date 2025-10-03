<script lang="ts">
	import type { Client, FilterOrComposite } from 'trailbase';
	import TrailBaseRecords from './TrailBaseRecords.svelte';
	import ChatRoomView from './ChatRoomView.svelte';

	interface ChatMessage {
		id: string | number;
		room_id: string;
		user_id: string;
		username: string;
		message: string;
		created_at: number;
	}

	interface Props {
		client: Client;
		roomId: string;
		username: string;
		userId?: string;
		verbose?: boolean;
	}

	let {
		client,
		roomId,
		username,
		userId = generateUserId(),
		verbose = false
	}: Props = $props();

	function generateUserId() {
		if (typeof window === 'undefined') return '';
		const STORAGE_KEY = 'chat_user_id';
		let storedId = localStorage.getItem(STORAGE_KEY);
		if (!storedId) {
			storedId = `user_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
			localStorage.setItem(STORAGE_KEY, storedId);
		}
		return storedId;
	}

	// Server-side filter: only messages for this room
	// Use $derived to update filters when roomId changes
	const roomFilters = $derived<FilterOrComposite[]>([
		{ column: 'room_id', op: 'equal', value: String(roomId) }
	]);

	// Sort by created_at ascending (oldest first)
	function sortByTime(a: ChatMessage, b: ChatMessage) {
		return a.created_at - b.created_at;
	}

	// Event callbacks for logging and debugging
	const handleInsert = (record: ChatMessage) => {
		if (verbose) {
			console.log('[ChatRoom] New message inserted:', record.message);
		}
		// Could add toast notification here
	};

	const handleUpdate = (record: ChatMessage) => {
		if (verbose) {
			console.log('[ChatRoom] Message updated:', record.id);
		}
	};

	const handleDelete = (record: ChatMessage) => {
		if (verbose) {
			console.log('[ChatRoom] Message deleted:', record.id);
		}
	};

	const handleError = (error: Error) => {
		console.error('[ChatRoom] Subscription error:', error);
		// Could show error toast to user
	};

	// Handler for sending messages - use $derived to recreate when roomId changes
	const createSendHandler = $derived((createFn: (data: Partial<ChatMessage>) => Promise<string | number>) => {
		// Capture current roomId value (ensure string type)
		const currentRoomId = String(roomId);
		const currentUserId = String(userId);
		const currentUsername = String(username);

		return async (messageText: string) => {
			try {
				await createFn({
					room_id: currentRoomId,
					user_id: currentUserId,
					username: currentUsername,
					message: messageText,
					created_at: Math.floor(Date.now() / 1000) // Temp value for optimistic UI
				});
			} catch (error) {
				console.error('[ChatRoom] Failed to send message:', error);
				throw error; // Re-throw to let view handle it
			}
		};
	});
</script>

<TrailBaseRecords
	{client}
	tableName="chat_messages"
	fetch={{ onMount: true, filters: roomFilters }}
	subscription={{ enabled: true, filters: roomFilters }}
	optimistic={{ create: true }}
	transforms={{ sort: sortByTime }}
	callbacks={{
		onInsert: handleInsert,
		onUpdate: handleUpdate,
		onDelete: handleDelete,
		onError: handleError
	}}
	{verbose}
>
	{#snippet children({ sortedRecords, create, isLoading, isCreating, status, isSubscribed })}
		<ChatRoomView
			{roomId}
			{username}
			{userId}
			messages={sortedRecords}
			{isLoading}
			{isCreating}
			{isSubscribed}
			{status}
			{verbose}
			onSendMessage={createSendHandler(create)}
		/>
	{/snippet}
</TrailBaseRecords>
