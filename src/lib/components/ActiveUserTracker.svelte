<script lang="ts">
	import type { Client } from 'trailbase';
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
	let recordsApi: {
		update: (id: string | number, data: Partial<UserActivityRecord>) => Promise<void>;
		create: (data: Partial<UserActivityRecord>) => Promise<string>;
	} | null = $state(null);

	// Generate unique session ID
	function generateSessionId() {
		return `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
	}

	// Get or create session ID from sessionStorage
	function getSessionId() {
		if (typeof window === 'undefined') return '';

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
		if (typeof window === 'undefined') return null;

		const STORAGE_KEY = `trailbase_record_id_${tableName}`;
		return sessionStorage.getItem(STORAGE_KEY);
	}

	function setSessionRecordId(id: string) {
		if (typeof window === 'undefined') return;

		const STORAGE_KEY = `trailbase_record_id_${tableName}`;
		sessionStorage.setItem(STORAGE_KEY, id);
		sessionRecordId = id;
	}

	// Filter: only active users within the time window
	function filterActiveUsers(record: UserActivityRecord) {
		const now = Math.floor(Date.now() / 1000);
		const activeWindowSec = Math.floor(activeWindowMs / 1000);
		const timeSinceUpdate = now - record.updated_at;
		return timeSinceUpdate <= activeWindowSec;
	}

	// Transform: count unique users
	function countUniqueUsers(records: UserActivityRecord[]): number {
		const uniqueUsers = new Set(records.map((record) => record.user_id));
		return uniqueUsers.size;
	}

	// Record user activity (upsert pattern)
	async function recordActivity() {
		if (!recordsApi) {
			if (verbose) {
				console.log('[ActiveUserTracker] Records API not ready yet, skipping heartbeat');
			}
			return;
		}

		try {
			if (sessionRecordId) {
				// Update existing record
				await recordsApi.update(sessionRecordId, {
					updated_at: Math.floor(Date.now() / 1000)
				});
				if (verbose) {
					console.log('[ActiveUserTracker] Heartbeat sent for record:', sessionRecordId);
				}
			} else {
				// Create new record with current timestamp
				const now = Math.floor(Date.now() / 1000);
				const newRecordId = await recordsApi.create({
					user_id: sessionId,
					updated_at: now,
					created_at: now
				});
				setSessionRecordId(newRecordId);
				if (verbose) {
					console.log('[ActiveUserTracker] Created new record:', newRecordId);
				}
			}
		} catch (error) {
			console.error('[ActiveUserTracker] Error recording activity:', error);
			// Reset record ID on error
			sessionRecordId = null;
			if (typeof window !== 'undefined') {
				sessionStorage.removeItem(`trailbase_record_id_${tableName}`);
			}
		}
	}

	// Effect to start heartbeat when recordsApi is ready
	$effect(() => {
		if (recordsApi && typeof window !== 'undefined' && !heartbeatInterval) {
			if (verbose) {
				console.log('[ActiveUserTracker] Records API ready, starting heartbeat');
			}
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
	if (typeof window !== 'undefined') {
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
	fetchOnMount={true}
	enableSubscription={true}
	optimisticCreate={true}
	optimisticUpdate={true}
	filter={filterActiveUsers}
	transform={countUniqueUsers}
	{verbose}
>
	{#snippet children(state)}
		{(recordsApi = {
			create: async (data: Partial<UserActivityRecord>) => String(await state.create(data)),
			update: state.update
		}), ''}
		{@render children?.({
			activeCount: state.transformedData,
			status: state.status,
			lastUpdate: state.lastUpdate,
			refresh: state.refresh
		} as any)}
	{/snippet}
</TrailBaseRecords>
