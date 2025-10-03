<script lang="ts">
	import "../../../app.css";
	import type { Client } from 'trailbase';
	import { createTrailBaseClient } from '$lib/trailbase';
	import ChatRoom from '$lib/components/ChatRoom.svelte';
	import { page } from '$app/stores';
	import { Input } from '$lib/components/ui/input';
	import { Button } from '$lib/components/ui/button';
	import { Card } from '$lib/components/ui/card';

	let client: Client | null = $state(null);
	let username = $state('');
	let isUsernameSet = $state(false);
	let storedUsername = '';

	// Initialize in browser only
	if (typeof window !== 'undefined') {
		client = createTrailBaseClient({ url: 'http://localhost:4000' });

		// Check for stored username
		storedUsername = localStorage.getItem('chat_username') || '';
		if (storedUsername) {
			username = storedUsername;
			isUsernameSet = true;
		}
	}

	// Get roomId from URL params
	const roomId = $derived($page.params.roomId || 'general');

	function setUsername() {
		if (username.trim()) {
			localStorage.setItem('chat_username', username.trim());
			isUsernameSet = true;
		}
	}

	function changeUsername() {
		isUsernameSet = false;
		username = '';
		localStorage.removeItem('chat_username');
	}
</script>

<svelte:head>
	<title>Chat - #{roomId}</title>
</svelte:head>

<main class="flex h-screen flex-col">
	{#if !client}
		<div class="flex h-full items-center justify-center">
			<p class="text-muted-foreground">Initializing client...</p>
		</div>
	{:else if !isUsernameSet}
		<div class="flex h-full items-center justify-center p-4">
			<Card class="w-full max-w-md p-6">
				<h1 class="mb-4 text-2xl font-bold">Enter Chat</h1>
				<p class="mb-4 text-sm text-muted-foreground">
					Choose a username to join <strong>#{roomId}</strong>
				</p>
				<form
					class="flex flex-col gap-4"
					onsubmit={(e) => {
						e.preventDefault();
						setUsername();
					}}
				>
					<Input
						bind:value={username}
						placeholder="Your username..."
						autofocus
						maxlength={20}
						required
					/>
					<Button type="submit" disabled={!username.trim()}>
						Join Chat
					</Button>
				</form>
			</Card>
		</div>
	{:else}
		<div class="flex h-full flex-col">
			<!-- Top bar -->
			<div class="flex items-center justify-between border-b bg-background px-4 py-2">
				<div class="flex items-center gap-2">
					<a href="/chat/general" class="text-sm text-muted-foreground hover:text-foreground">
						Chats
					</a>
					<span class="text-muted-foreground">/</span>
					<span class="text-sm font-medium">#{roomId}</span>
				</div>
				<div class="flex items-center gap-2">
					<span class="text-sm text-muted-foreground">
						{username}
					</span>
					<Button variant="ghost" size="sm" onclick={changeUsername}>
						Change
					</Button>
				</div>
			</div>

			<!-- Chat -->
			<div class="flex-1 overflow-hidden">
				<ChatRoom {client} {roomId} {username} verbose={true} />
			</div>
		</div>
	{/if}
</main>

<style>
	:global(html, body) {
		height: 100%;
		margin: 0;
		padding: 0;
	}
</style>
