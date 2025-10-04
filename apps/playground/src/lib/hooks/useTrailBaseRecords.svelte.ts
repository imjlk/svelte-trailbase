import { untrack } from 'svelte';
import { browser } from '$app/environment';
import type { Client } from 'trailbase';
import type { UseRecordsStoreOptions, UseRecordsStoreReturn, BaseRecord } from '$lib/types/trailbase';

/**
 * Composable hook for managing TrailBase records with CRUD operations.
 *
 * Handles:
 * - Reactive fetching on filter changes
 * - Optimistic updates with rollback on errors
 * - Loading states for all operations
 * - Manual record manipulation for subscription events
 *
 * @example
 * ```ts
 * const store = useTrailBaseRecords<ChatMessage>({
 *   client,
 *   tableName: 'chat_messages',
 *   fetch: { onMount: true, filters: roomFilters },
 *   optimistic: { create: true }
 * });
 *
 * const { records, create, isLoading } = store;
 * await create({ message: 'Hello' });
 * ```
 */
export function useTrailBaseRecords<T extends BaseRecord>(
	options: UseRecordsStoreOptions<T>
): UseRecordsStoreReturn<T> {
	const {
		client,
		tableName,
		fetch = {},
		optimistic = {},
		verbose = false,
		onRecordsChange
	} = options;

	// State
	let records = $state<T[]>([]);
	let status = $state('Initializing...');
	let lastUpdate = $state(new Date().toISOString());

	// Loading states
	let isLoading = $state(false);
	let isFetching = $state(false);
	let isCreating = $state(false);
	let isUpdating = $state(false);
	let isDeleting = $state(false);

	// Track pending creates (optimistic updates waiting for server response)
	let pendingCreates = $state<Map<string | number, boolean>>(new Map());

	// Previous filter value for change detection
	let prevFiltersJson = $state('');

	const log = (...args: any[]) => {
		if (verbose) {
			console.log(`[useTrailBaseRecords:${tableName}]`, ...args);
		}
	};

	// Type-safe helpers
	const getRecordId = (record: T): string | number => {
		return (record as any).id;
	};

	const recordExists = (id: string | number): boolean => {
		return records.some((r) => getRecordId(r) === id);
	};

	const findRecordIndex = (id: string | number): number => {
		return records.findIndex((r) => getRecordId(r) === id);
	};

	/**
	 * Fetch all records from the server.
	 * Called on mount, filter changes, or manual refresh.
	 */
	async function fetchRecords() {
		isFetching = true;
		isLoading = true;
		try {
			status = 'Fetching...';
			log('Fetching records...');

			const filters = fetch.filters || [];
			if (filters.length > 0) {
				log('Using filters:', filters);
			}

			const response = await client.records(tableName).list({
				filters: filters.length > 0 ? filters : undefined
			});
			records = (response?.records || []) as T[];

			lastUpdate = new Date().toISOString();
			status = 'Connected';

			log(`Fetched ${records.length} records`);
			onRecordsChange?.(records);
		} catch (error) {
			console.error(`[useTrailBaseRecords:${tableName}] Error fetching records:`, error);
			status = 'Error: ' + (error instanceof Error ? error.message : 'Unknown error');
		} finally {
			isFetching = false;
			isLoading = false;
		}
	}

	/**
	 * Create a new record with optimistic updates.
	 */
	async function create(data: Partial<T>): Promise<string | number> {
		isCreating = true;
		isLoading = true;

		// Generate temporary ID for optimistic update
		const tempId = `temp_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
		const shouldOptimistic = optimistic.create ?? true;
		const optimisticRecord = shouldOptimistic ? ({ ...data, id: tempId } as unknown as T) : null;

		// Optimistically add to local state
		if (optimisticRecord) {
			records = [...records, optimisticRecord];
			lastUpdate = new Date().toISOString();
			log('Optimistically added record with temp ID:', tempId);
			pendingCreates.set(tempId, true);
		}

		try {
			log('Creating record:', data);

			// Clear pending BEFORE the request so subscription events can process
			if (optimisticRecord) {
				pendingCreates.delete(tempId);
			}

			const id = await client.records(tableName).create(data);
			log('Record created with ID:', id);

			// Replace temp record with real one
			if (optimisticRecord) {
				const tempIndex = records.findIndex((r) => getRecordId(r) === tempId);
				if (tempIndex !== -1) {
					log('Replacing temp record with real record:', id);
					const realRecord = { ...data, id } as unknown as T;
					records[tempIndex] = realRecord;
					records = [...records]; // Trigger reactivity
				}
			}

			onRecordsChange?.(records);
			return id;
		} catch (error) {
			// Rollback optimistic update on error
			if (optimisticRecord) {
				records = records.filter((r) => getRecordId(r) !== tempId);
				pendingCreates.delete(tempId);
				log('Rolled back optimistic create due to error');
			}
			const err = new Error(
				`[useTrailBaseRecords:${tableName}] Failed to create record`,
				{ cause: error }
			);
			console.error(err);
			throw err;
		} finally {
			isCreating = false;
			isLoading = false;
		}
	}

	/**
	 * Update a record with optimistic updates.
	 */
	async function update(id: string | number, data: Partial<T>): Promise<void> {
		isUpdating = true;
		isLoading = true;

		const index = findRecordIndex(id);
		const originalRecord = index !== -1 ? { ...records[index] } : null;
		const shouldOptimistic = optimistic.update ?? true;

		// Optimistically update local state
		if (shouldOptimistic && index !== -1) {
			records[index] = { ...records[index], ...data };
			records = [...records];
			lastUpdate = new Date().toISOString();
			log('Optimistically updated record:', id);
		}

		try {
			log('Updating record:', id, data);
			await client.records(tableName).update(id as any, data);
			log('Record updated:', id);
			onRecordsChange?.(records);
		} catch (error) {
			// Rollback optimistic update on error
			if (shouldOptimistic && originalRecord && index !== -1) {
				records[index] = originalRecord;
				records = [...records];
				log('Rolled back optimistic update due to error');
			}
			const err = new Error(
				`[useTrailBaseRecords:${tableName}] Failed to update record (id: ${id})`,
				{ cause: error }
			);
			console.error(err);
			throw err;
		} finally {
			isUpdating = false;
			isLoading = false;
		}
	}

	/**
	 * Delete a record with optimistic updates.
	 */
	async function deleteRecord(id: string | number): Promise<void> {
		isDeleting = true;
		isLoading = true;

		const index = findRecordIndex(id);
		const deletedRecord = index !== -1 ? { ...records[index] } : null;
		const shouldOptimistic = optimistic.delete ?? true;

		// Optimistically remove from local state
		if (shouldOptimistic && index !== -1) {
			records = records.filter((r) => getRecordId(r) !== id);
			lastUpdate = new Date().toISOString();
			log('Optimistically deleted record:', id);
		}

		try {
			log('Deleting record:', id);
			await client.records(tableName).delete(id as any);
			log('Record deleted:', id);
			onRecordsChange?.(records);
		} catch (error) {
			// Rollback optimistic delete on error
			if (shouldOptimistic && deletedRecord) {
				records = [...records.slice(0, index), deletedRecord, ...records.slice(index)];
				log('Rolled back optimistic delete due to error');
			}
			const err = new Error(
				`[useTrailBaseRecords:${tableName}] Failed to delete record (id: ${id})`,
				{ cause: error }
			);
			console.error(err);
			throw err;
		} finally {
			isDeleting = false;
			isLoading = false;
		}
	}

	/**
	 * Manual record manipulation functions for subscription events.
	 * These bypass the API and directly manipulate local state.
	 */
	function addRecord(record: T) {
		const id = getRecordId(record);

		// Skip if record already exists
		if (recordExists(id)) {
			log('Skipping addRecord - record already exists:', id);
			return;
		}

		// Remove any temp records before adding the real one
		const tempRecords = records.filter((r) => {
			const id = getRecordId(r);
			return typeof id === 'string' && id.startsWith('temp_');
		});

		if (tempRecords.length > 0) {
			log(`Removing ${tempRecords.length} temp records, adding real record`);
			records = records.filter((r) => {
				const id = getRecordId(r);
				return !(typeof id === 'string' && id.startsWith('temp_'));
			});
		}

		records = [...records, record];
		lastUpdate = new Date().toISOString();
		log('Added record from subscription:', id);
		onRecordsChange?.(records);
	}

	function replaceRecord(id: string | number, data: Partial<T>) {
		const index = findRecordIndex(id);
		if (index !== -1) {
			records[index] = { ...records[index], ...data };
			records = [...records];
			lastUpdate = new Date().toISOString();
			log('Replaced record from subscription:', id);
			onRecordsChange?.(records);
		}
	}

	function removeRecord(id: string | number) {
		records = records.filter((r) => getRecordId(r) !== id);
		lastUpdate = new Date().toISOString();
		log('Removed record from subscription:', id);
		onRecordsChange?.(records);
	}

	/**
	 * Reactive fetch on filter changes.
	 * Uses correct $effect pattern to avoid infinite loops:
	 * 1. Track dependencies (filters)
	 * 2. Compare with previous values using JSON.stringify
	 * 3. Early return if no changes
	 * 4. Update previous values
	 * 5. Do work in untrack() to prevent tracking internal state changes
	 */
	$effect(() => {
		const currentFiltersJson = JSON.stringify(fetch.filters || []);

		// Early return if filters haven't changed (prevents infinite loop)
		if (currentFiltersJson === prevFiltersJson) {
			return;
		}

		log('Filters changed, refetching records');
		log('Previous filters:', prevFiltersJson);
		log('Current filters:', currentFiltersJson);

		// Update previous value
		prevFiltersJson = currentFiltersJson;

		// Fetch in untrack to prevent tracking state changes
		untrack(() => {
			fetchRecords();
		});
	});

	/**
	 * Fetch on mount if configured.
	 */
	if (browser && (fetch.onMount ?? true)) {
		log('Fetching on mount');
		fetchRecords();
	}

	// Use getters to maintain reactivity when returning from a function
	return {
		get records() { return records; },
		get isLoading() { return isLoading; },
		get isFetching() { return isFetching; },
		get isCreating() { return isCreating; },
		get isUpdating() { return isUpdating; },
		get isDeleting() { return isDeleting; },
		get lastUpdate() { return lastUpdate; },
		get status() { return status; },
		fetchRecords,
		create,
		update,
		deleteRecord,
		addRecord,
		replaceRecord,
		removeRecord
	};
}
