import type { Client, FilterOrComposite, Event } from 'trailbase';
import type { Snippet } from 'svelte';

/**
 * Generic base record type that all TrailBase records must extend.
 * Auto-generated types from @types/index.d.ts should extend this.
 */
export interface BaseRecord {
	id: string | number;
	[key: string]: any;
}

/**
 * Configuration for fetching records
 */
export interface FetchConfig {
	/** Fetch records when component mounts (default: true) */
	onMount?: boolean;
	/** Fetch records when subscription connects (default: false) */
	onSubscribe?: boolean;
	/** Server-side filters for list() API calls */
	filters?: FilterOrComposite[];
}

/**
 * Configuration for real-time subscriptions
 */
export interface SubscriptionConfig {
	/** Enable real-time subscription (default: true) */
	enabled?: boolean;
	/** Server-side filters for subscription */
	filters?: FilterOrComposite[];
	/** Auto-reconnect on connection loss (default: true) */
	autoReconnect?: boolean;
	/** Max reconnection attempts (default: 3) */
	maxRetries?: number;
	/** Initial retry delay in milliseconds (default: 1000) */
	retryDelayMs?: number;
	/** Maximum retry delay in milliseconds (default: 10000) */
	maxRetryDelayMs?: number;
}

/**
 * Configuration for optimistic updates
 */
export interface OptimisticConfig {
	/** Update UI immediately on create (default: true) */
	create?: boolean;
	/** Update UI immediately on update (default: true) */
	update?: boolean;
	/** Update UI immediately on delete (default: true) */
	delete?: boolean;
}

/**
 * Configuration for client-side transforms
 */
export interface TransformConfig<T extends BaseRecord, TTransformed = T[]> {
	/** Client-side filter function */
	filter?: (record: T) => boolean;
	/** Client-side sort function */
	sort?: (a: T, b: T) => number;
	/** Transform records array to any shape */
	transform?: (records: T[]) => TTransformed;
}

/**
 * Event callbacks for record operations
 */
export interface RecordsCallbacks<T extends BaseRecord> {
	/** Callback on records change */
	onRecordsChange?: (records: T[]) => void;
	/** Callback on insert event */
	onInsert?: (record: T) => void;
	/** Callback on update event */
	onUpdate?: (record: T) => void;
	/** Callback on delete event */
	onDelete?: (record: T) => void;
	/** Callback on subscription errors */
	onError?: (error: Error) => void;
}

/**
 * Exposed API from TrailBaseRecords component
 */
export interface RecordsAPI<T extends BaseRecord, TTransformed = T[]> {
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

/**
 * Props for TrailBaseRecords component with grouped configurations
 *
 * @template T - The record type (should use auto-generated types from @types/index.d.ts)
 * @template TTransformed - The transformed data type (defaults to T[])
 *
 * @example
 * ```svelte
 * <TrailBaseRecords<Todo> {client} tableName="todos">
 *   {#snippet children({ records, create, update, deleteRecord })}
 *     {#each records as todo}
 *       <div>
 *         <span>{todo.title}</span>
 *         <button onclick={() => deleteRecord(todo.id)}>Delete</button>
 *       </div>
 *     {/each}
 *     <button onclick={() => create({ title: 'New Todo' })}>
 *       Add Todo
 *     </button>
 *   {/snippet}
 * </TrailBaseRecords>
 * ```
 */
export interface TrailBaseRecordsProps<T extends BaseRecord, TTransformed = T[]> {
	/** TrailBase client instance */
	client: Client;
	/** Name of the TrailBase table */
	tableName: string;

	/** Fetching configuration */
	fetch?: FetchConfig;
	/** Subscription configuration */
	subscription?: SubscriptionConfig;
	/** Optimistic updates configuration */
	optimistic?: OptimisticConfig;
	/** Client-side transforms configuration */
	transforms?: TransformConfig<T, TTransformed>;
	/** Event callbacks */
	callbacks?: RecordsCallbacks<T>;

	/** Enable debug logging (default: false) */
	verbose?: boolean;

	/** Svelte 5 snippet for rendering */
	children: Snippet<[RecordsAPI<T, TTransformed>]>;
}

/**
 * Options for creating a subscription hook
 * @example
 * ```typescript
 * const { connected, reconnect } = useSubscription({
 *   client: trailbaseClient,
 *   tableName: 'todos',
 *   config: {
 *     enabled: true,
 *     autoReconnect: true,
 *     maxRetries: 5
 *   }
 * });
 * ```
 */
export interface UseSubscriptionOptions {
	/** TrailBase client instance */
	client: Client | null;
	/** Name of the TrailBase table to subscribe to */
	tableName: string;
	/** Subscription configuration options */
	config?: SubscriptionConfig;
	/** Enable debug logging */
	verbose?: boolean;
	/** Callback fired when subscription receives events */
	onUpdate?: (event: Event) => void;
	/** Callback fired when subscription encounters errors */
	onError?: (error: Error) => void;
}

/**
 * Return type for subscription hook
 */
export interface UseSubscriptionReturn {
	/** Whether subscription is connected */
	connected: boolean;
	/** Current retry count */
	retryCount: number;
	/** Manually reconnect */
	reconnect: () => void;
	/** Manually disconnect */
	disconnect: () => void;
}

/**
 * Options for creating a records store hook
 */
export interface UseRecordsStoreOptions<T extends BaseRecord> {
	client: Client;
	tableName: string;
	fetch?: FetchConfig;
	optimistic?: OptimisticConfig;
	verbose?: boolean;
	onRecordsChange?: (records: T[]) => void;
}

/**
 * Return type for records store hook
 */
export interface UseRecordsStoreReturn<T extends BaseRecord> {
	/** All records */
	records: T[];
	/** Loading states */
	isLoading: boolean;
	isFetching: boolean;
	isCreating: boolean;
	isUpdating: boolean;
	isDeleting: boolean;
	/** Last update timestamp */
	lastUpdate: string;
	/** Status message */
	status: string;
	/** CRUD operations */
	fetchRecords: () => Promise<void>;
	create: (data: Partial<T>) => Promise<string | number>;
	update: (id: string | number, data: Partial<T>) => Promise<void>;
	deleteRecord: (id: string | number) => Promise<void>;
	/** Manual record manipulation for subscription events */
	addRecord: (record: T) => void;
	replaceRecord: (id: string | number, data: Partial<T>) => void;
	removeRecord: (id: string | number) => void;
}
