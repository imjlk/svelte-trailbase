import type { Client, FilterOrComposite, Event } from 'trailbase';
import { untrack } from 'svelte';
import { browser } from '$app/environment';

/**
 * Configuration options for TrailBase subscription
 */
export interface SubscriptionOptions {
	/** TrailBase client instance */
	client: Client | null;
	/** Name of the table to subscribe to */
	tableName: string;
	/** Optional server-side filters for subscription */
	filters?: FilterOrComposite[];
	/** Enable automatic reconnection on connection loss (default: false) */
	autoReconnect?: boolean;
	/** Maximum number of reconnection attempts (default: 3) */
	maxRetries?: number;
	/** Initial retry delay in milliseconds (default: 1000) */
	retryDelayMs?: number;
	/** Maximum retry delay in milliseconds (default: 10000) */
	maxRetryDelayMs?: number;
	/** Enable debug logging (default: false) */
	verbose?: boolean;
	/** Callback fired on subscription events (Insert, Update, Delete) */
	onUpdate?: (event: Event) => void;
	/** Callback fired on subscription errors */
	onError?: (error: Error) => void;
}

/**
 * TrailBase subscription state management using Svelte 5 runes.
 *
 * Provides reactive real-time subscription to TrailBase tables with automatic
 * reconnection, exponential backoff, and error handling.
 *
 * @template T - The type of records in the subscribed table
 *
 * @example
 * ```ts
 * const subscription = new TrailBaseSubscription<Todo>({
 *   client,
 *   tableName: 'todos',
 *   autoReconnect: true,
 *   onUpdate: (event) => {
 *     if ('Insert' in event) console.log('New:', event.Insert);
 *   }
 * });
 *
 * // Reactive state
 * const isConnected = $derived(subscription.connected);
 * ```
 */
export class TrailBaseSubscription<T = any> {
	// Reactive state using $state rune
	private _subscription = $state<ReadableStream<Event> | null>(null);
	private _reader = $state<ReadableStreamDefaultReader<Event> | null>(null);
	private _retryCount = $state(0);
	private _lastEvent = $state<Event | null>(null);
	private _lastEventData = $state<T | null>(null);
	private _eventType = $state<'Insert' | 'Update' | 'Delete' | 'Error' | null>(null);
	private _reconnectTimeout: number | null = null;

	// Derived state using $derived rune
	/** Whether the subscription is currently connected and active */
	readonly connected = $derived(this._subscription !== null && this._reader !== null);
	/** Current number of reconnection attempts */
	readonly retryCount = $derived(this._retryCount);
	/** Last received subscription event */
	readonly lastEvent = $derived(this._lastEvent);
	/** Data from the last event (Insert/Update/Delete payload) */
	readonly lastEventData = $derived(this._lastEventData);
	/** Type of the last event ('Insert', 'Update', 'Delete', or 'Error') */
	readonly eventType = $derived(this._eventType);

	private readonly client: Client | null;
	private readonly tableName: string;
	private readonly filters: FilterOrComposite[];
	private readonly autoReconnect: boolean;
	private readonly maxRetries: number;
	private readonly retryDelayMs: number;
	private readonly maxRetryDelayMs: number;
	private readonly verbose: boolean;
	private readonly onUpdate?: (event: Event) => void;
	private readonly onError?: (error: Error) => void;

	constructor(options: SubscriptionOptions) {
		this.client = options.client;
		this.tableName = options.tableName;
		this.filters = options.filters || [];
		this.autoReconnect = options.autoReconnect ?? false;
		this.maxRetries = options.maxRetries ?? 3;
		this.retryDelayMs = options.retryDelayMs ?? 1000;
		this.maxRetryDelayMs = options.maxRetryDelayMs ?? 10000;
		this.verbose = options.verbose ?? false;
		this.onUpdate = options.onUpdate;
		this.onError = options.onError;

		// Auto-initialize in browser
		if (browser && this.client) {
			this.log('Browser detected, setting up subscription');
			this.connect();
		}
	}

	private log(...args: any[]) {
		if (this.verbose) {
			console.log(`[TrailBaseSubscription:${this.tableName}]`, ...args);
		}
	}

	/**
	 * Establish connection to TrailBase subscription stream.
	 * Automatically cleans up any existing connection before connecting.
	 */
	async connect() {
		if (!this.client) {
			this.log('Client not provided, skipping subscription');
			return;
		}

		// Cleanup any existing subscription
		await this.disconnect();

		try {
			this.log('Setting up subscription');
			console.log(`[TrailBaseSubscription:${this.tableName}] 🔍 Subscription filters:`, JSON.stringify(this.filters, null, 2));

			const recordApi = this.client.records(this.tableName);
			const subscribeOpts = this.filters.length > 0 ? { filters: this.filters } : {};
			console.log(`[TrailBaseSubscription:${this.tableName}] 🔍 Subscribe options:`, JSON.stringify(subscribeOpts, null, 2));

			const subscribePromise = recordApi.subscribeAll(subscribeOpts);
			const timeoutPromise = new Promise<never>((_, reject) =>
				setTimeout(() => reject(new Error('Subscription timeout after 5s')), 5000)
			);

			this._subscription = await Promise.race([subscribePromise, timeoutPromise]);
			this.log('Subscription response received');

			if (this._subscription) {
				this._reader = this._subscription.getReader();
				this._retryCount = 0;
				this.log('Subscription established');

				this.readStream();
			}
		} catch (error) {
			const err = error instanceof Error ? error : new Error(String(error));
			this.log('Subscription setup error:', err);
			await this.disconnect();
			this.onError?.(err);

			// Auto-reconnect on setup error if enabled
			if (this.autoReconnect && this._retryCount < this.maxRetries) {
				this.scheduleReconnect();
			}
		}
	}

	private async readStream() {
		try {
			while (this._reader) {
				const { done, value } = await this._reader.read();
				if (done) {
					this.log('Subscription stream closed');
					await this.disconnect();

					// Auto-reconnect if enabled
					if (this.autoReconnect && this._retryCount < this.maxRetries) {
						this.scheduleReconnect();
					}
					break;
				}

				// Parse event and update state
				this._lastEvent = value;
				if ('Insert' in value) {
					this._eventType = 'Insert';
					this._lastEventData = value.Insert as T;
				} else if ('Update' in value) {
					this._eventType = 'Update';
					this._lastEventData = value.Update as T;
				} else if ('Delete' in value) {
					this._eventType = 'Delete';
					this._lastEventData = value.Delete as T;
				} else if ('Error' in value) {
					this._eventType = 'Error';
					this._lastEventData = value.Error as T;
				}

				this.log('Subscription update:', value);
				this.onUpdate?.(value);
			}
		} catch (error) {
			const err = error instanceof Error ? error : new Error(String(error));
			this.log('Subscription read error:', err);
			await this.disconnect();
			this.onError?.(err);

			// Auto-reconnect on error if enabled
			if (this.autoReconnect && this._retryCount < this.maxRetries) {
				this.scheduleReconnect();
			}
		}
	}

	private scheduleReconnect() {
		const delay = Math.min(
			this.retryDelayMs * Math.pow(2, this._retryCount),
			this.maxRetryDelayMs
		);
		this.log(`Reconnecting in ${delay}ms (attempt ${this._retryCount + 1}/${this.maxRetries})`);
		this._retryCount++;
		this._reconnectTimeout = window.setTimeout(() => this.connect(), delay);
	}

	/**
	 * Disconnect from the subscription stream and cancel any pending reconnection attempts.
	 * Safe to call multiple times.
	 */
	async disconnect() {
		untrack(() => {
			if (this._reconnectTimeout) {
				clearTimeout(this._reconnectTimeout);
				this._reconnectTimeout = null;
			}

			const readerToCancel = this._reader;
			this._reader = null;
			this._subscription = null;

			if (readerToCancel) {
				try {
					readerToCancel.cancel();
				} catch (e) {
					// Ignore cleanup errors
				}
			}
		});
	}
}
