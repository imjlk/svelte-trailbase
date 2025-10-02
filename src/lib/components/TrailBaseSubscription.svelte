<script lang="ts" generics="T = any">
  import type { Client, FilterOrComposite, Event } from 'trailbase';
  import type { Snippet } from 'svelte';
  import { untrack } from 'svelte';

  interface SubscriptionState<T> {
    isSubscribed: boolean;
    retryCount: number;
    lastEvent: Event | null;
    lastEventData: T | null;
    eventType: 'Insert' | 'Update' | 'Delete' | 'Error' | null;
  }

  interface Props<T> {
    client: Client | null;
    tableName: string;
    filters?: Array<FilterOrComposite>;
    autoReconnect?: boolean;
    maxRetries?: number;
    verbose?: boolean;
    onStatusChange?: (isConnected: boolean) => void;
    onUpdate?: (event: Event) => void;
    onError?: (error: Error) => void;
    children: Snippet<[SubscriptionState<T>]>;
    /**
     * Type hint for inferring event data type.
     * Pass the constructor or a type instance (not used at runtime).
     * @example recordType: {} as UserActivityRecord
     */
    recordType?: T;
  }

  let {
    client,
    tableName,
    filters = [],
    autoReconnect = false,
    maxRetries = 3,
    verbose = false,
    onStatusChange,
    onUpdate,
    onError,
    children,
    recordType
  }: Props<T> = $props();

  let subscription: ReadableStream<Event> | null = $state(null);
  let subscriptionReader: ReadableStreamDefaultReader<Event> | null = $state(null);
  let isSubscribed = $derived(subscription !== null && subscriptionReader !== null);
  let retryCount = $state(0);
  let reconnectTimeout: number | null = null;
  let lastEvent: Event | null = $state(null);
  let lastEventData: T | null = $state(null);
  let eventType: 'Insert' | 'Update' | 'Delete' | 'Error' | null = $state(null);

  // Derived state for slot props
  const state = $derived<SubscriptionState<T>>({
    isSubscribed,
    retryCount,
    lastEvent,
    lastEventData,
    eventType
  });

  const log = (...args: any[]) => {
    if (verbose) {
      console.log('[TrailBaseSubscription]', ...args);
    }
  };

  // Cleanup subscription
  const cleanup = async () => {
    untrack(() => {
      if (reconnectTimeout) {
        clearTimeout(reconnectTimeout);
        reconnectTimeout = null;
      }

      const readerToCancel = subscriptionReader;
      subscriptionReader = null;
      subscription = null;

      if (readerToCancel) {
        try {
          readerToCancel.cancel();
        } catch (e) {
          // Ignore cleanup errors
        }
      }
    });
  };

  // Subscribe to TrailBase table
  const setupSubscription = async () => {
    if (!client) {
      log('Client not provided, skipping subscription');
      return;
    }

    // Cleanup any existing subscription
    await cleanup();

    try {
      log('Setting up subscription for table:', tableName);
      log('Filters:', filters);

      const recordApi = client.records(tableName);
      log('RecordApi created:', recordApi);

      const subscribeOpts = filters.length > 0 ? { filters } : {};
      log('Subscribe options:', subscribeOpts);

      log('Calling subscribeAll...');
      const subscribePromise = recordApi.subscribeAll(subscribeOpts);
      log('subscribeAll called, waiting for response...');

      const timeoutPromise = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Subscription timeout after 5s')), 5000)
      );

      subscription = await Promise.race([subscribePromise, timeoutPromise]);
      log('Subscription response received:', subscription);

      if (subscription) {
        subscriptionReader = subscription.getReader();
        retryCount = 0; // Reset retry count on successful connection
        onStatusChange?.(true);
        log('Subscription established');

        const readStream = async () => {
          try {
            while (true) {
              const { done, value } = await subscriptionReader!.read();
              if (done) {
                log('Subscription stream closed');
                await cleanup();
                onStatusChange?.(false);

                // Auto-reconnect if enabled
                if (autoReconnect && retryCount < maxRetries) {
                  const delay = Math.min(1000 * Math.pow(2, retryCount), 10000);
                  log(`Reconnecting in ${delay}ms (attempt ${retryCount + 1}/${maxRetries})`);
                  retryCount++;
                  reconnectTimeout = window.setTimeout(() => setupSubscription(), delay);
                }
                break;
              }

              // Parse event and update state
              lastEvent = value;
              if ('Insert' in value) {
                eventType = 'Insert';
                lastEventData = value.Insert as T;
              } else if ('Update' in value) {
                eventType = 'Update';
                lastEventData = value.Update as T;
              } else if ('Delete' in value) {
                eventType = 'Delete';
                lastEventData = value.Delete as T;
              } else if ('Error' in value) {
                eventType = 'Error';
                lastEventData = value.Error as T;
              }

              log('Subscription update:', value);
              onUpdate?.(value);
            }
          } catch (error) {
            const err = error instanceof Error ? error : new Error(String(error));
            log('Subscription read error:', err);
            await cleanup();
            onStatusChange?.(false);
            onError?.(err);

            // Auto-reconnect on error if enabled
            if (autoReconnect && retryCount < maxRetries) {
              const delay = Math.min(1000 * Math.pow(2, retryCount), 10000);
              log(`Reconnecting in ${delay}ms (attempt ${retryCount + 1}/${maxRetries})`);
              retryCount++;
              reconnectTimeout = window.setTimeout(() => setupSubscription(), delay);
            }
          }
        };

        readStream();
      }
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error));
      log('Subscription setup error:', err);
      await cleanup();
      onStatusChange?.(false);
      onError?.(err);

      // Auto-reconnect on setup error if enabled
      if (autoReconnect && retryCount < maxRetries) {
        const delay = Math.min(1000 * Math.pow(2, retryCount), 10000);
        log(`Reconnecting in ${delay}ms (attempt ${retryCount + 1}/${maxRetries})`);
        retryCount++;
        reconnectTimeout = window.setTimeout(() => setupSubscription(), delay);
      }
    }
  };

  // Initialize subscription in browser only
  if (typeof window !== 'undefined' && client) {
    log('Browser detected, setting up subscription');
    setupSubscription();
  }
</script>

{@render children(state)}
