import type { Client, FilterOrComposite, Event } from 'trailbase';
import { untrack } from 'svelte';

export interface SubscriptionOptions {
	client: Client | null;
	tableName: string;
	filters?: FilterOrComposite[];
	autoReconnect?: boolean;
	maxRetries?: number;
	retryDelayMs?: number;
	maxRetryDelayMs?: number;
	verbose?: boolean;
	onUpdate?: (event: Event) => void;
	onError?: (error: Error) => void;
}

/**
 * TrailBase subscription state using Svelte 5 runes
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
	readonly connected = $derived(this._subscription !== null && this._reader !== null);
	readonly retryCount = $derived(this._retryCount);
	readonly lastEvent = $derived(this._lastEvent);
	readonly lastEventData = $derived(this._lastEventData);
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
		if (typeof window !== 'undefined' && this.client) {
			this.log('Browser detected, setting up subscription');
			this.connect();
		}
	}

	private log(...args: any[]) {
		if (this.verbose) {
			console.log(`[TrailBaseSubscription:${this.tableName}]`, ...args);
		}
	}

	async connect() {
		if (!this.client) {
			this.log('Client not provided, skipping subscription');
			return;
		}

		// Cleanup any existing subscription
		await this.disconnect();

		try {
			this.log('Setting up subscription');
			this.log('Filters:', this.filters);

			const recordApi = this.client.records(this.tableName);
			const subscribeOpts = this.filters.length > 0 ? { filters: this.filters } : {};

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
