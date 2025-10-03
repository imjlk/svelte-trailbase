import { TrailBaseSubscription } from '$lib/trailbase/subscription.svelte';
import { untrack } from 'svelte';
import { browser } from '$app/environment';
import type { UseSubscriptionOptions, UseSubscriptionReturn } from '$lib/types/trailbase';

/**
 * Composable hook for managing TrailBase subscriptions with reactive filter changes.
 *
 * Handles:
 * - Automatic subscription creation/recreation on filter changes
 * - Proper cleanup on component unmount
 * - Avoids $effect infinite loops using previous value tracking
 *
 * @example
 * ```ts
 * const subscription = useSubscription({
 *   client,
 *   tableName: 'chat_messages',
 *   config: { enabled: true, filters: roomFilters },
 *   onUpdate: handleEvent
 * });
 *
 * const isConnected = $derived(subscription.connected);
 * ```
 */
export function useSubscription(options: UseSubscriptionOptions): UseSubscriptionReturn {
	const {
		client,
		tableName,
		config = {},
		verbose = false,
		onUpdate,
		onError
	} = options;

	let subscription = $state<TrailBaseSubscription | null>(null);
	let prevFiltersJson = $state('');
	let prevEnabled = $state(config.enabled ?? true);

	const log = (...args: any[]) => {
		if (verbose) {
			console.log(`[useSubscription:${tableName}]`, ...args);
		}
	};

	/**
	 * Create a new subscription instance.
	 * Called reactively when filters or enabled state changes.
	 */
	function createSubscription() {
		if (!client || !config.enabled) {
			log('Subscription disabled or no client');
			return null;
		}

		log('Creating new subscription with filters:', config.filters);

		return new TrailBaseSubscription({
			client,
			tableName,
			filters: config.filters || [],
			autoReconnect: config.autoReconnect ?? true,
			maxRetries: config.maxRetries ?? 3,
			retryDelayMs: config.retryDelayMs,
			maxRetryDelayMs: config.maxRetryDelayMs,
			verbose,
			onUpdate,
			onError
		});
	}

	/**
	 * Recreate subscription when filters or enabled state changes.
	 * Uses correct $effect pattern to avoid infinite loops:
	 * 1. Track dependencies (filters, enabled)
	 * 2. Compare with previous values using JSON.stringify
	 * 3. Early return if no changes
	 * 4. Update previous values
	 * 5. Do work in untrack() to prevent tracking internal state changes
	 */
	$effect(() => {
		const currentFiltersJson = JSON.stringify(config.filters || []);
		const currentEnabled = config.enabled ?? true;

		// Early return if nothing changed (prevents infinite loop)
		if (currentFiltersJson === prevFiltersJson && currentEnabled === prevEnabled) {
			return;
		}

		log('Filters or enabled state changed, recreating subscription');
		log('Previous filters:', prevFiltersJson);
		log('Current filters:', currentFiltersJson);
		log('Enabled:', currentEnabled);

		// Update previous values
		prevFiltersJson = currentFiltersJson;
		prevEnabled = currentEnabled;

		// Disconnect old subscription and create new one
		// Use untrack to prevent tracking state changes inside disconnect/create
		untrack(() => {
			if (subscription) {
				log('Disconnecting old subscription');
				subscription.disconnect();
			}

			if (currentEnabled) {
				subscription = createSubscription();
			} else {
				subscription = null;
			}
		});
	});

	/**
	 * Cleanup on component unmount.
	 * Return cleanup function from $effect.
	 */
	$effect(() => {
		return () => {
			log('Cleaning up subscription');
			untrack(() => {
				subscription?.disconnect();
			});
		};
	});

	/**
	 * Manual reconnect function (e.g., for retry button)
	 */
	function reconnect() {
		log('Manual reconnect requested');
		untrack(() => {
			if (subscription) {
				subscription.disconnect();
			}
			if (config.enabled ?? true) {
				subscription = createSubscription();
			}
		});
	}

	/**
	 * Manual disconnect function
	 */
	function disconnect() {
		log('Manual disconnect requested');
		untrack(() => {
			subscription?.disconnect();
			subscription = null;
		});
	}

	// Derived values must be declared as variables, not in object literals
	const connected = $derived(subscription?.connected ?? false);
	const retryCount = $derived(subscription?.retryCount ?? 0);

	// Use getters to maintain reactivity
	return {
		get connected() { return connected; },
		get retryCount() { return retryCount; },
		reconnect,
		disconnect
	};
}
