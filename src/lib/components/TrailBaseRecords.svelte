<!--
	@component
	TrailBaseRecords - Generic component for managing TrailBase records with real-time subscriptions.

	Provides reactive state management for TrailBase tables with:
	- Real-time subscriptions with auto-reconnect
	- Optimistic updates with rollback on errors
	- Client-side filtering, sorting, and transformation
	- Granular loading states
	- Type-safe CRUD operations

	@example
	```svelte
	<TrailBaseRecords<Todo>
		{client}
		tableName="todos"
		optimisticCreate={true}
	>
		{#snippet children({ records, create, update, deleteRecord })}
			{#each records as todo}
				<div>{todo.title}</div>
			{/each}
		{/snippet}
	</TrailBaseRecords>
	```
-->
<script lang="ts" generics="T extends Record<string, any>, TTransformed = T[]">
	import type { Client, FilterOrComposite, Event } from 'trailbase';
	import { TrailBaseSubscription } from '$lib/trailbase/subscription.svelte';
	import type { Snippet } from 'svelte';

	/**
	 * Props for TrailBaseRecords component
	 * @template T - The record type from the TrailBase table
	 * @template TTransformed - The transformed data type (defaults to T[])
	 */
	interface Props<T, TTransformed> {
		/** TrailBase client instance */
		client: Client;
		/** Name of the TrailBase table */
		tableName: string;

		// Fetching options
		/** Fetch records when component mounts (default: true) */
		fetchOnMount?: boolean;
		/** Fetch records when subscription connects (default: false) */
		fetchOnSubscribe?: boolean;

		// Subscription options
		/** Enable real-time subscription (default: true) */
		enableSubscription?: boolean;
		/** Server-side filters for subscription (default: []) */
		subscriptionFilters?: FilterOrComposite[];
		/** Auto-reconnect on connection loss (default: true) */
		autoReconnect?: boolean;
		/** Max reconnection attempts (default: 3) */
		maxRetries?: number;

		// Optimistic update options
		/** Update UI immediately on create (default: true) */
		optimisticCreate?: boolean;
		/** Update UI immediately on update (default: true) */
		optimisticUpdate?: boolean;
		/** Update UI immediately on delete (default: true) */
		optimisticDelete?: boolean;

		// Client-side filtering/sorting/transforming
		/** Client-side filter function */
		filter?: (record: T) => boolean;
		/** Client-side sort function */
		sort?: (a: T, b: T) => number;
		/** Transform records array to any shape */
		transform?: (records: T[]) => TTransformed;

		// Event handlers
		/** Callback on records change */
		onRecordsChange?: (records: T[]) => void;
		/** Callback on insert event */
		onInsert?: (record: T) => void;
		/** Callback on update event */
		onUpdate?: (record: T) => void;
		/** Callback on delete event */
		onDelete?: (record: T) => void;

		// Debug
		/** Enable debug logging (default: false) */
		verbose?: boolean;

		/** Svelte 5 snippet for rendering */
		children: Snippet<
			[
				{
					/** All fetched records */
					records: T[];
					/** Records after client-side filter */
					filteredRecords: T[];
					/** Records after client-side sort */
					sortedRecords: T[];
					/** Data after transform function */
					transformedData: TTransformed;
					/** Whether subscription is active */
					isSubscribed: boolean;
					/** Connection status text */
					status: string;
					/** ISO timestamp of last update */
					lastUpdate: string;
					/** Any operation in progress */
					isLoading: boolean;
					/** Fetching records */
					isFetching: boolean;
					/** Creating record */
					isCreating: boolean;
					/** Updating record */
					isUpdating: boolean;
					/** Deleting record */
					isDeleting: boolean;
					/** Manually refresh records */
					refresh: () => Promise<void>;
					/** Create a new record */
					create: (data: Partial<T>) => Promise<string | number>;
					/** Update a record */
					update: (id: string | number, data: Partial<T>) => Promise<void>;
					/** Delete a record */
					deleteRecord: (id: string | number) => Promise<void>;
				}
			]
		>;
	}

	let {
		client,
		tableName,
		fetchOnMount = true,
		fetchOnSubscribe = false,
		enableSubscription = true,
		subscriptionFilters = [],
		autoReconnect = true,
		maxRetries = 3,
		optimisticCreate = true,
		optimisticUpdate = true,
		optimisticDelete = true,
		filter,
		sort,
		transform,
		onRecordsChange,
		onInsert,
		onUpdate,
		onDelete,
		verbose = false,
		children
	}: Props<T, TTransformed> = $props();

	// Local records state
	let records = $state<T[]>([]);
	let status = $state('Initializing...');
	let lastUpdate = $state(new Date().toISOString());

	// Loading states
	let isLoading = $state(false);
	let isFetching = $state(false);
	let isCreating = $state(false);
	let isUpdating = $state(false);
	let isDeleting = $state(false);

	const log = (...args: any[]) => {
		if (verbose) {
			console.log(`[TrailBaseRecords:${tableName}]`, ...args);
		}
	};

	// Type-safe helper to get record ID
	const getRecordId = (record: T): string | number => {
		return (record as any).id;
	};

	// Type-safe helper to check if record exists
	const recordExists = (id: string | number): boolean => {
		return records.some((r) => getRecordId(r) === id);
	};

	// Type-safe helper to find record index
	const findRecordIndex = (id: string | number): number => {
		return records.findIndex((r) => getRecordId(r) === id);
	};

	// Create subscription instance if enabled
	const subscription = enableSubscription
		? new TrailBaseSubscription<T>({
				client,
				tableName,
				filters: subscriptionFilters,
				autoReconnect,
				maxRetries,
				verbose,
				onUpdate: handleSubscriptionEvent,
				onError: (error) => {
					status = 'Error: ' + error.message;
				}
		  })
		: null;

	// Reactive state from subscription
	const isSubscribed = $derived(subscription?.connected ?? false);

	// Watch subscription connection state
	$effect(() => {
		if (subscription?.connected) {
			status = 'Subscribed';
			log('Subscription established');
			if (fetchOnSubscribe) {
				fetchRecords();
			}
		} else if (subscription && !subscription.connected) {
			status = 'Disconnected';
			log('Subscription closed');
		}
	});

	// Filtered records
	const filteredRecords = $derived(filter ? records.filter(filter) : records);

	// Sorted records
	const sortedRecords = $derived(sort ? [...filteredRecords].sort(sort) : filteredRecords);

	// Transformed data
	const transformedData = $derived<TTransformed>(
		transform ? transform(sortedRecords) : (sortedRecords as TTransformed)
	);

	// Fetch all records
	async function fetchRecords() {
		isFetching = true;
		isLoading = true;
		try {
			status = 'Fetching...';
			log('Fetching records...');

			const response = await client.records(tableName).list();
			records = (response?.records || []) as T[];

			lastUpdate = new Date().toISOString();
			status = 'Connected';

			log(`Fetched ${records.length} records`);
			onRecordsChange?.(records);

			return response;
		} catch (error) {
			console.error(`[TrailBaseRecords:${tableName}] Error fetching records:`, error);
			status = 'Error: ' + (error instanceof Error ? error.message : 'Unknown error');
			return null;
		} finally {
			isFetching = false;
			isLoading = false;
		}
	}

	// Create a new record
	async function create(data: Partial<T>): Promise<string | number> {
		isCreating = true;
		isLoading = true;

		// Generate temporary ID for optimistic update
		const tempId = `temp_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
		const optimisticRecord = optimisticCreate ? ({ ...data, id: tempId } as unknown as T) : null;

		// Optimistically add to local state
		if (optimisticRecord) {
			records = [...records, optimisticRecord];
			lastUpdate = new Date().toISOString();
			log('Optimistically added record with temp ID:', tempId);
		}

		try {
			log('Creating record:', data);
			const id = await client.records(tableName).create(data);
			log('Record created with ID:', id);

			// Replace optimistic record with real one
			if (optimisticRecord) {
				const index = findRecordIndex(tempId);
				if (index !== -1) {
					records[index] = { ...data, id } as unknown as T;
					records = [...records];
					log('Replaced temp record with real ID:', id);
				}
			}

			return id;
		} catch (error) {
			// Rollback optimistic update on error
			if (optimisticRecord) {
				records = records.filter((r) => getRecordId(r) !== tempId);
				log('Rolled back optimistic create due to error');
			}
			const err = new Error(
				`[TrailBaseRecords:${tableName}] Failed to create record`,
				{ cause: error }
			);
			console.error(err);
			throw err;
		} finally {
			isCreating = false;
			isLoading = false;
		}
	}

	// Update a record
	async function updateRecord(id: string | number, data: Partial<T>): Promise<void> {
		isUpdating = true;
		isLoading = true;

		const index = findRecordIndex(id);
		const originalRecord = index !== -1 ? { ...records[index] } : null;

		// Optimistically update local state
		if (optimisticUpdate && index !== -1) {
			records[index] = { ...records[index], ...data };
			records = [...records];
			lastUpdate = new Date().toISOString();
			log('Optimistically updated record:', id);
		}

		try {
			log('Updating record:', id, data);
			await client.records(tableName).update(id as any, data);
			log('Record updated:', id);
		} catch (error) {
			// Rollback optimistic update on error
			if (optimisticUpdate && originalRecord && index !== -1) {
				records[index] = originalRecord;
				records = [...records];
				log('Rolled back optimistic update due to error');
			}
			const err = new Error(
				`[TrailBaseRecords:${tableName}] Failed to update record (id: ${id})`,
				{ cause: error }
			);
			console.error(err);
			throw err;
		} finally {
			isUpdating = false;
			isLoading = false;
		}
	}

	// Delete a record
	async function deleteRecord(id: string | number): Promise<void> {
		isDeleting = true;
		isLoading = true;

		const index = findRecordIndex(id);
		const deletedRecord = index !== -1 ? { ...records[index] } : null;

		// Optimistically remove from local state
		if (optimisticDelete && index !== -1) {
			records = records.filter((r) => getRecordId(r) !== id);
			lastUpdate = new Date().toISOString();
			log('Optimistically deleted record:', id);
		}

		try {
			log('Deleting record:', id);
			await client.records(tableName).delete(id as any);
			log('Record deleted:', id);
		} catch (error) {
			// Rollback optimistic delete on error
			if (optimisticDelete && deletedRecord) {
				records = [...records.slice(0, index), deletedRecord, ...records.slice(index)];
				log('Rolled back optimistic delete due to error');
			}
			const err = new Error(
				`[TrailBaseRecords:${tableName}] Failed to delete record (id: ${id})`,
				{ cause: error }
			);
			console.error(err);
			throw err;
		} finally {
			isDeleting = false;
			isLoading = false;
		}
	}

	// Handle subscription events
	function handleSubscriptionEvent(event: Event) {
		log('Subscription event:', event);

		if ('Insert' in event) {
			const newRecord = event.Insert as T;
			log('Insert event:', newRecord);

			if (!recordExists(getRecordId(newRecord))) {
				records = [...records, newRecord];
				lastUpdate = new Date().toISOString();
			}

			onInsert?.(newRecord);
			onRecordsChange?.(records);
		} else if ('Update' in event) {
			const updatedRecord = event.Update as T;
			log('Update event:', updatedRecord);

			const index = findRecordIndex(getRecordId(updatedRecord));
			if (index !== -1) {
				records[index] = updatedRecord;
				records = [...records];
				lastUpdate = new Date().toISOString();
			}

			onUpdate?.(updatedRecord);
			onRecordsChange?.(records);
		} else if ('Delete' in event) {
			const deletedRecord = event.Delete as T;
			log('Delete event:', deletedRecord);

			records = records.filter((r) => getRecordId(r) !== getRecordId(deletedRecord));
			lastUpdate = new Date().toISOString();

			onDelete?.(deletedRecord);
			onRecordsChange?.(records);
		}
	}

	// Public refresh function
	async function refresh() {
		await fetchRecords();
	}

	// Initialize in browser only
	if (typeof window !== 'undefined' && fetchOnMount) {
		log('Fetching on mount');
		fetchRecords();
	}

	// Cleanup on component unmount
	$effect(() => {
		return () => {
			if (subscription) {
				log('Component unmounting, disconnecting subscription');
				subscription.disconnect();
			}
		};
	});
</script>

{@render children({
	records,
	filteredRecords,
	sortedRecords,
	transformedData,
	isSubscribed,
	status,
	lastUpdate,
	isLoading,
	isFetching,
	isCreating,
	isUpdating,
	isDeleting,
	refresh,
	create,
	update: updateRecord,
	deleteRecord
})}
