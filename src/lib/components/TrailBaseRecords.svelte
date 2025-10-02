<script lang="ts" generics="T extends Record<string, any>, TTransformed = T[]">
	import type { Client, FilterOrComposite, Event } from 'trailbase';
	import { TrailBaseSubscription } from '$lib/trailbase/subscription.svelte';
	import type { Snippet } from 'svelte';

	interface Props<T, TTransformed> {
		client: Client;
		tableName: string;

		// Fetching options
		fetchOnMount?: boolean;
		fetchOnSubscribe?: boolean;

		// Subscription options
		enableSubscription?: boolean;
		subscriptionFilters?: FilterOrComposite[];
		autoReconnect?: boolean;
		maxRetries?: number;

		// Optimistic update options
		optimisticCreate?: boolean;
		optimisticUpdate?: boolean;
		optimisticDelete?: boolean;

		// Client-side filtering/sorting/transforming
		filter?: (record: T) => boolean;
		sort?: (a: T, b: T) => number;
		transform?: (records: T[]) => TTransformed;

		// Event handlers
		onRecordsChange?: (records: T[]) => void;
		onInsert?: (record: T) => void;
		onUpdate?: (record: T) => void;
		onDelete?: (record: T) => void;

		// Debug
		verbose?: boolean;

		children: Snippet<
			[
				{
					records: T[];
					filteredRecords: T[];
					sortedRecords: T[];
					transformedData: TTransformed;
					isSubscribed: boolean;
					status: string;
					lastUpdate: string;
					refresh: () => Promise<void>;
					create: (data: Partial<T>) => Promise<string | number>;
					update: (id: string | number, data: Partial<T>) => Promise<void>;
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

	const log = (...args: any[]) => {
		if (verbose) {
			console.log(`[TrailBaseRecords:${tableName}]`, ...args);
		}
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
		}
	}

	// Create a new record
	async function create(data: Partial<T>): Promise<string | number> {
		try {
			log('Creating record:', data);
			const id = await client.records(tableName).create(data);
			log('Record created with ID:', id);

			// Optimistically add to local state if enabled
			if (optimisticCreate) {
				const newRecord = { ...data, id } as unknown as T;
				const exists = records.some((r: any) => r.id === id);
				if (!exists) {
					records = [...records, newRecord];
					lastUpdate = new Date().toISOString();
					log('Optimistically added new record:', id);
				}
			}

			return id;
		} catch (error) {
			console.error(`[TrailBaseRecords:${tableName}] Error creating record:`, error);
			throw error;
		}
	}

	// Update a record
	async function updateRecord(id: string | number, data: Partial<T>): Promise<void> {
		try {
			log('Updating record:', id, data);
			await client.records(tableName).update(id as any, data);
			log('Record updated:', id);

			// Optimistically update local state if enabled
			if (optimisticUpdate) {
				const index = records.findIndex((r: any) => r.id === id);
				if (index !== -1) {
					records[index] = { ...records[index], ...data };
					records = [...records];
					lastUpdate = new Date().toISOString();
					log('Optimistically updated record:', id);
				}
			}
		} catch (error) {
			console.error(`[TrailBaseRecords:${tableName}] Error updating record:`, error);
			throw error;
		}
	}

	// Delete a record
	async function deleteRecord(id: string | number): Promise<void> {
		try {
			log('Deleting record:', id);
			await client.records(tableName).delete(id as any);
			log('Record deleted:', id);

			// Optimistically remove from local state if enabled
			if (optimisticDelete) {
				records = records.filter((r: any) => r.id !== id);
				lastUpdate = new Date().toISOString();
				log('Optimistically deleted record:', id);
			}
		} catch (error) {
			console.error(`[TrailBaseRecords:${tableName}] Error deleting record:`, error);
			throw error;
		}
	}

	// Handle subscription events
	function handleSubscriptionEvent(event: Event) {
		log('Subscription event:', event);

		if ('Insert' in event) {
			const newRecord = event.Insert as T;
			log('Insert event:', newRecord);

			const exists = records.some((r: any) => r.id === (newRecord as any).id);
			if (!exists) {
				records = [...records, newRecord];
				lastUpdate = new Date().toISOString();
			}

			onInsert?.(newRecord);
			onRecordsChange?.(records);
		} else if ('Update' in event) {
			const updatedRecord = event.Update as T;
			log('Update event:', updatedRecord);

			const index = records.findIndex((r: any) => r.id === (updatedRecord as any).id);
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

			records = records.filter((r: any) => r.id !== (deletedRecord as any).id);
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
</script>

{@render children({
	records,
	filteredRecords,
	sortedRecords,
	transformedData,
	isSubscribed,
	status,
	lastUpdate,
	refresh,
	create,
	update: updateRecord,
	deleteRecord
})}
