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
	<TrailBaseRecords
		{client}
		tableName="chat_messages"
		fetch={{ onMount: true, filters: roomFilters }}
		subscription={{ enabled: true, filters: roomFilters }}
		optimistic={{ create: true }}
		transforms={{ sort: sortByTime }}
		callbacks={{
			onInsert: (msg) => console.log('New message:', msg),
			onUpdate: (msg) => console.log('Updated:', msg),
			onDelete: (msg) => console.log('Deleted:', msg),
			onError: (err) => console.error('Error:', err)
		}}
	>
		{#snippet children({ sortedRecords, create, isLoading })}
			{#each sortedRecords as msg}
				<div>{msg.message}</div>
			{/each}
		{/snippet}
	</TrailBaseRecords>
	```
-->
<script lang="ts" generics="T extends BaseRecord, TTransformed = T[]">
	import type { Event } from 'trailbase';
	import { useSubscription } from '$lib/hooks/useSubscription.svelte';
	import { useTrailBaseRecords } from '$lib/hooks/useTrailBaseRecords.svelte';
	import type {
		TrailBaseRecordsProps,
		BaseRecord,
		FetchConfig,
		SubscriptionConfig,
		OptimisticConfig,
		TransformConfig
	} from '$lib/types/trailbase';

	let {
		client,
		tableName,
		fetch = {},
		subscription = {},
		optimistic = {},
		transforms = {},
		callbacks = {},
		verbose = false,
		children
	}: TrailBaseRecordsProps<T, TTransformed> = $props();

	// Destructure configs with defaults
	const fetchConfig: FetchConfig = {
		onMount: fetch.onMount ?? true,
		onSubscribe: fetch.onSubscribe ?? false,
		filters: fetch.filters ?? []
	};

	const subscriptionConfig: SubscriptionConfig = {
		enabled: subscription.enabled ?? true,
		filters: subscription.filters ?? fetch.filters ?? [],
		autoReconnect: subscription.autoReconnect ?? true,
		maxRetries: subscription.maxRetries ?? 3,
		retryDelayMs: subscription.retryDelayMs,
		maxRetryDelayMs: subscription.maxRetryDelayMs
	};

	const optimisticConfig: OptimisticConfig = {
		create: optimistic.create ?? true,
		update: optimistic.update ?? true,
		delete: optimistic.delete ?? true
	};

	const transformConfig: TransformConfig<T, TTransformed> = {
		filter: transforms.filter,
		sort: transforms.sort,
		transform: transforms.transform
	};

	const log = (...args: any[]) => {
		if (verbose) {
			console.log(`[TrailBaseRecords:${tableName}]`, ...args);
		}
	};

	// Type-safe helper to get record ID
	const getRecordId = (record: T): string | number => {
		return (record as any).id;
	};

	/**
	 * Initialize records store hook
	 * IMPORTANT: Don't destructure! It breaks reactivity in Svelte 5
	 */
	const store = useTrailBaseRecords<T>({
		client,
		tableName,
		fetch: fetchConfig,
		optimistic: optimisticConfig,
		verbose,
		onRecordsChange: callbacks.onRecordsChange
	});

	/**
	 * Handle subscription events.
	 * Integrates with the records store to update local state.
	 */
	function handleSubscriptionEvent(event: Event) {
		log('Subscription event received:', event);

		if ('Insert' in event) {
			const newRecord = event.Insert as T;
			log('Insert event:', newRecord);
			store.addRecord(newRecord);
			callbacks.onInsert?.(newRecord);
		} else if ('Update' in event) {
			const updatedRecord = event.Update as T;
			log('Update event:', updatedRecord);
			const id = getRecordId(updatedRecord);
			store.replaceRecord(id, updatedRecord);
			callbacks.onUpdate?.(updatedRecord);
		} else if ('Delete' in event) {
			const deletedRecord = event.Delete as T;
			log('Delete event:', deletedRecord);
			const id = getRecordId(deletedRecord);
			store.removeRecord(id);
			callbacks.onDelete?.(deletedRecord);
		}
	}

	/**
	 * Initialize subscription hook
	 */
	const subscriptionHook = useSubscription({
		client,
		tableName,
		config: subscriptionConfig,
		verbose,
		onUpdate: handleSubscriptionEvent,
		onError: callbacks.onError
	});

	/**
	 * Fetch on subscription connect if configured
	 */
	$effect(() => {
		if (subscriptionHook.connected && fetchConfig.onSubscribe) {
			log('Subscription connected, fetching records');
			store.fetchRecords();
		}
	});

	/**
	 * Compute derived values for client-side filtering, sorting, and transforming
	 */
	const filteredRecords = $derived(
		transformConfig.filter ? store.records.filter(transformConfig.filter) : store.records
	);

	const sortedRecords = $derived(
		transformConfig.sort ? [...filteredRecords].sort(transformConfig.sort) : filteredRecords
	);

	const transformedData = $derived<TTransformed>(
		transformConfig.transform
			? transformConfig.transform(sortedRecords)
			: (sortedRecords as TTransformed)
	);

	/**
	 * Compute final status message
	 */
	const status = $derived(
		subscriptionHook.connected ? 'Subscribed' : store.status === 'Connected' ? 'Connected' : store.status
	);

	/**
	 * Public refresh function
	 */
	async function refresh() {
		await store.fetchRecords();
	}
</script>

{@render children({
	records: store.records,
	filteredRecords,
	sortedRecords,
	transformedData,
	isSubscribed: subscriptionHook.connected,
	status,
	lastUpdate: store.lastUpdate,
	isLoading: store.isLoading,
	isFetching: store.isFetching,
	isCreating: store.isCreating,
	isUpdating: store.isUpdating,
	isDeleting: store.isDeleting,
	refresh,
	create: store.create,
	update: store.update,
	deleteRecord: store.deleteRecord
})}
