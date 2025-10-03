<script lang="ts">
	import type { Client } from 'trailbase';
	import { browser } from '$app/environment';
	import TrailBaseRecords from './TrailBaseRecords.svelte';
	import type { Snippet } from 'svelte';
	import type { UserActivitySelect } from '../../types';

	// Use Select type but ensure required fields are non-optional
	// and make id compatible with TrailBase API (string in API, number in DB)
	interface UserActivityRecord extends Omit<UserActivitySelect, 'id' | 'updated_at'> {
		id: number | string; // TrailBase returns string from API but uses number in DB
		updated_at: number; // Make required for our use case
	}

	interface ActiveUserState {
		activeCount: number;
		status: string;
		lastUpdate: string;
		refresh: () => Promise<void>;
	}

	interface Props {
		client: Client;
		tableName?: string;
		activeWindowMs?: number;
		heartbeatIntervalMs?: number;
		getUserId?: () => string;
		verbose?: boolean;
		children?: Snippet<[ActiveUserState]>;
	}

	let {
		client,
		tableName = 'user_activity',
		activeWindowMs = 5 * 60 * 1000,
		heartbeatIntervalMs = 4 * 60 * 1000,
		getUserId = generateSessionId,
		verbose = false,
		children
	}: Props = $props();

	let sessionId = '';
	let heartbeatInterval: number | null = null;
	let sessionRecordId: string | null = null;
	let isReady = $state(false);

	// Store CRUD functions from TrailBaseRecords
	let createFn = $state<((data: Partial<UserActivityRecord>) => Promise<string | number>) | null>(null);
	let updateFn = $state<((id: string | number, data: Partial<UserActivityRecord>) => Promise<void>) | null>(null);

	// Generate unique session ID
	function generateSessionId() {
		return `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
	}

	// Get or create session ID from sessionStorage
	function getSessionId() {
		if (!browser) return '';

		const STORAGE_KEY = `trailbase_session_id_${tableName}`;
		let storedId = sessionStorage.getItem(STORAGE_KEY);

		if (!storedId) {
			storedId = getUserId();
			sessionStorage.setItem(STORAGE_KEY, storedId);
		}

		return storedId;
	}

	// Get or create session record ID from sessionStorage
	function getSessionRecordId() {
		if (!browser) return null;

		const STORAGE_KEY = `trailbase_record_id_${tableName}`;
		return sessionStorage.getItem(STORAGE_KEY);
	}

	function setSessionRecordId(id: string) {
		if (!browser) return;

		const STORAGE_KEY = `trailbase_record_id_${tableName}`;
		sessionStorage.setItem(STORAGE_KEY, id);
		sessionRecordId = id;
	}

	// Filter: only active users within the time window
	function filterActiveUsers(record: UserActivityRecord) {
		const now = Math.floor(Date.now() / 1000);
		const activeWindowSec = Math.floor(activeWindowMs / 1000);
		const timeSinceUpdate = now - record.updated_at;
		const isActive = timeSinceUpdate <= activeWindowSec;

		if (verbose) {
			console.log('[ActiveUserTracker] Filter check:', {
				user_id: record.user_id,
				now,
				updated_at: record.updated_at,
				timeSinceUpdate,
				activeWindowSec,
				isActive
			});
		}

		return isActive;
	}

	// Transform: count unique users
	function countUniqueUsers(records: UserActivityRecord[]): number {
		const uniqueUsers = new Set(records.map((record) => record.user_id));

		if (verbose) {
			console.log('[ActiveUserTracker] Counting users:', {
				totalRecords: records.length,
				uniqueCount: uniqueUsers.size,
				userIds: Array.from(uniqueUsers)
			});
		}

		return uniqueUsers.size;
	}

	// Record user activity (upsert pattern)
	async function recordActivity() {
		if (!createFn || !updateFn) {
			if (verbose) {
				console.log('[ActiveUserTracker] CRUD functions not ready yet, skipping heartbeat');
			}
			return;
		}

		try {
			if (sessionRecordId) {
				// Update existing record
				await updateFn(sessionRecordId, {
					updated_at: Math.floor(Date.now() / 1000)
				});
				if (verbose) {
					console.log('[ActiveUserTracker] Heartbeat sent for record:', sessionRecordId);
				}
			} else {
				// Create new record with current timestamp
				const now = Math.floor(Date.now() / 1000);
				const newRecordId = await createFn({
					user_id: sessionId,
					updated_at: now,
					created_at: now
				});
				setSessionRecordId(String(newRecordId));
				if (verbose) {
					console.log('[ActiveUserTracker] Created new record:', newRecordId);
				}
			}
		} catch (error) {
			console.error('[ActiveUserTracker] Error recording activity:', error);
			// Reset record ID on error
			sessionRecordId = null;
			if (browser) {
				sessionStorage.removeItem(`trailbase_record_id_${tableName}`);
			}
		}
	}

	// Effect to start heartbeat when CRUD functions are ready
	$effect(() => {
		if (createFn && updateFn && browser && !heartbeatInterval) {
			if (verbose) {
				console.log('[ActiveUserTracker] CRUD functions ready, starting heartbeat');
			}
			isReady = true;
			startHeartbeat();
		}
	});

	// Start heartbeat to keep session alive
	function startHeartbeat() {
		recordActivity();
		heartbeatInterval = window.setInterval(() => {
			recordActivity();
		}, heartbeatIntervalMs);
	}

	// Stop heartbeat
	function stopHeartbeat() {
		if (heartbeatInterval) {
			clearInterval(heartbeatInterval);
			heartbeatInterval = null;
		}
	}

	// Initialize in browser only (skip SSR)
	if (browser) {
		sessionId = getSessionId();
		sessionRecordId = getSessionRecordId();

		if (verbose) {
			console.log('[ActiveUserTracker] Initialized with sessionId:', sessionId);
			console.log('[ActiveUserTracker] Existing recordId:', sessionRecordId);
		}

		// Cleanup on page unload
		window.addEventListener('beforeunload', () => {
			stopHeartbeat();
		});
	}
</script>

<TrailBaseRecords
	{client}
	{tableName}
	fetch={{ onMount: true }}
	subscription={{ enabled: true }}
	optimistic={{ create: true, update: true }}
	transforms={{ filter: filterActiveUsers, transform: countUniqueUsers }}
	{verbose}
>
	{#snippet children(state)}
		{#if !isReady}
			{(createFn = state.create), (updateFn = state.update), ''}
		{/if}
		{#if verbose}
			{console.log('[ActiveUserTracker] Rendering with transformedData:', state.transformedData, 'from', state.records.length, 'records')}
		{/if}
		{@render children?.({
			activeCount: state.transformedData,
			status: state.status,
			lastUpdate: state.lastUpdate,
			refresh: state.refresh
		} as any)}
	{/snippet}
</TrailBaseRecords>
