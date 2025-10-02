<script lang="ts">
  import type { Client } from 'trailbase';
  import { createTrailBaseClient } from '$lib/trailbase';
  import TrailBaseSubscription from '$lib/components/TrailBaseSubscription.svelte';

  interface UserActivityRecord {
    id: number;
    user_id: string;
    created_at: number;
    updated_at: number;
    ip_address?: string | null;
    user_agent?: string | null;
    metadata?: any;
  }

  let client: Client | null = $state(null);
  let activeCount = $state(0);
  let status = $state('Connecting...');
  let lastUpdate = $state(new Date().toISOString());
  let sessionId = '';
  let heartbeatInterval: number | null = null;
  let isInitialized = false;

  // Function to get current active user count
  const getActiveUserCount = async () => {
    if (!client) {
      status = 'Client not initialized';
      return null;
    }

    try {
      // Get all records
      const response = await client.records('user_activity').list();
      const records = response?.records || [];

      // Client-side filter: only users active in last 5 minutes
      // Based on updated_at timestamp (no activity_type needed)
      const now = Math.floor(Date.now() / 1000);
      const fiveMinutes = 5 * 60;

      const activeRecords = records.filter((record: any) => {
        const timeSinceUpdate = now - record.updated_at;
        return timeSinceUpdate <= fiveMinutes;
      });

      // Count unique users
      const uniqueUsers = new Set(activeRecords.map((record: any) => record.user_id));
      activeCount = uniqueUsers.size;

      console.log('[Active Users] Total:', records.length, 'Active (5min):', activeRecords.length, 'Unique:', activeCount);

      lastUpdate = new Date().toISOString();
      status = 'Connected';
      return response;
    } catch (error) {
      console.error('Error getting active user count:', error);
      status = 'Error: ' + (error instanceof Error ? error.message : 'Unknown error');
      return null;
    }
  };

  // Generate unique session ID
  const generateSessionId = () => {
    return `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  };

  // Get or create session ID from sessionStorage
  const getSessionId = () => {
    if (typeof window === 'undefined') return '';

    const STORAGE_KEY = 'trailbase_session_id';
    let storedId = sessionStorage.getItem(STORAGE_KEY);

    if (!storedId) {
      storedId = generateSessionId();
      sessionStorage.setItem(STORAGE_KEY, storedId);
      console.log('[Session] Created new session ID:', storedId);
    } else {
      console.log('[Session] Using existing session ID:', storedId);
    }

    return storedId;
  };

  // Store the current session record ID
  let sessionRecordId: string | null = null;

  // Get or create session record ID from sessionStorage
  const getSessionRecordId = () => {
    if (typeof window === 'undefined') return null;

    const STORAGE_KEY = 'trailbase_record_id';
    return sessionStorage.getItem(STORAGE_KEY);
  };

  const setSessionRecordId = (id: string) => {
    if (typeof window === 'undefined') return;

    const STORAGE_KEY = 'trailbase_record_id';
    sessionStorage.setItem(STORAGE_KEY, id);
    sessionRecordId = id;
  };

  // Record user activity (upsert pattern)
  // No activity_type needed - we only use updated_at for filtering
  const recordActivity = async () => {
    if (!client) {
      console.error('[Activity] Client not initialized');
      return;
    }

    try {
      if (sessionRecordId) {
        // Update existing record - only need to update updated_at timestamp
        console.log('[Activity] Sending heartbeat...');
        await client.records('user_activity').update(sessionRecordId, {
          updated_at: Math.floor(Date.now() / 1000)
        });
        console.log('[Activity] Heartbeat sent for session:', sessionId, 'Record ID:', sessionRecordId);
      } else {
        // Create new record - only user_id is needed
        console.log('[Activity] Creating new session record...');

        const createPromise = client.records('user_activity').create({
          user_id: sessionId
        });

        const timeoutPromise = new Promise((_, reject) =>
          setTimeout(() => reject(new Error('Create timeout after 5s')), 5000)
        );

        const newRecordId = await Promise.race([createPromise, timeoutPromise]);
        setSessionRecordId(newRecordId);
        console.log('[Activity] Created new session:', sessionId, 'Record ID:', newRecordId);
      }
    } catch (error) {
      console.error('[Activity] Error recording:', error);
      status = 'Error: ' + (error instanceof Error ? error.message : 'Unknown error');
      // Reset record ID on error, will try to create again
      sessionRecordId = null;
      if (typeof window !== 'undefined') {
        sessionStorage.removeItem('trailbase_record_id');
      }
    }
  };

  // Start heartbeat to keep session alive
  const startHeartbeat = () => {
    // Record initial activity
    recordActivity();

    // Send heartbeat every 4 minutes
    heartbeatInterval = window.setInterval(() => {
      recordActivity();
    }, 4 * 60 * 1000);
  };

  // Stop heartbeat
  const stopHeartbeat = () => {
    if (heartbeatInterval) {
      clearInterval(heartbeatInterval);
      heartbeatInterval = null;
    }
  };

  // Handle subscription status changes
  const handleStatusChange = (isConnected: boolean) => {
    if (isConnected) {
      status = 'Connected (Subscribed)';
    } else {
      status = 'Connection closed';
    }
  };

  // Handle subscription updates (refresh count)
  const handleSubscriptionUpdate = (event: any) => {
    console.log('[+page.svelte] Subscription update received, refreshing count...');
    getActiveUserCount();
  };

  // Auto-refresh count periodically to catch inactive users
  let autoRefreshInterval: number | null = null;

  const startAutoRefresh = () => {
    // Refresh count every 60 seconds to catch timeouts
    autoRefreshInterval = window.setInterval(() => {
      console.log('[Auto-refresh] Updating count...');
      getActiveUserCount();
    }, 60 * 1000); // 60 seconds
  };

  const stopAutoRefresh = () => {
    if (autoRefreshInterval) {
      clearInterval(autoRefreshInterval);
      autoRefreshInterval = null;
    }
  };

  // Initialize in browser only (skip SSR)
  if (typeof window !== 'undefined') {
    console.log('[+page.svelte] Browser detected, initializing...');

    // Get or create session ID from sessionStorage
    sessionId = getSessionId();

    // Get existing record ID if available
    sessionRecordId = getSessionRecordId();
    if (sessionRecordId) {
      console.log('[Session] Using existing record ID:', sessionRecordId);
    }

    // Initialize TrailBase client
    client = createTrailBaseClient({ url: 'http://localhost:4000' });
    console.log('[+page.svelte] client created:', client);

    status = 'Initializing...';

    // Start tracking activity
    startHeartbeat();

    // Start auto-refresh to catch inactive users
    startAutoRefresh();

    // Get initial count
    getActiveUserCount();

    // Refresh count when window gains focus
    const handleFocus = () => {
      console.log('[Focus] Window focused, refreshing count...');
      getActiveUserCount();
    };

    window.addEventListener('focus', handleFocus);

    // Cleanup on page unload
    window.addEventListener('beforeunload', () => {
      stopHeartbeat();
      stopAutoRefresh();
    });
  } else {
    console.log('[+page.svelte] Server-side, skipping initialization');
  }

  // Architecture:
  // - Heartbeat every 4 minutes → updates `updated_at` timestamp
  // - Active user filter: `updated_at` within last 5 minutes
  // - Auto-refresh every 60 seconds to catch inactive users
  // - No `activity_type` column needed (soft delete pattern)

  const refreshCount = async () => {
    status = 'Refreshing...';
    await getActiveUserCount();
  };
</script>

<main>
  <h1>Trailbase Concurrent User Tracker</h1>

  <div class="card">
    <h2>Active Users: {activeCount}</h2>
    <p>Status: {status}</p>

    {#if client}
      <TrailBaseSubscription
        {client}
        tableName="user_activity"
        recordType={{} as UserActivityRecord}
        verbose={true}
        onStatusChange={handleStatusChange}
        onUpdate={handleSubscriptionUpdate}
      >
        {#snippet children({ isSubscribed, eventType, lastEventData })}
          <div class="subscription-status">
            <span class="status-indicator {isSubscribed ? 'connected' : 'disconnected'}"></span>
            <span>
              {isSubscribed ? 'Subscribed' : 'Not Subscribed'}
              {#if eventType && lastEventData}
                - Last: {eventType}
                {#if lastEventData.user_id}
                  ({lastEventData.user_id.substring(0, 20)}...)
                {/if}
              {/if}
            </span>
          </div>
        {/snippet}
      </TrailBaseSubscription>
    {/if}

    <p>Last update: {lastUpdate}</p>

    <div class="controls">
      <button onclick={refreshCount}>
        Refresh Count
      </button>
    </div>

    <details>
      <summary>How This Works</summary>
      <p>
        Simple concurrent user tracking using only <code>updated_at</code> timestamp:
      </p>
      <ul>
        <li>Each browser tab creates a unique session with a heartbeat (every 4 minutes)</li>
        <li>Users are active if <code>updated_at</code> is within the last 5 minutes</li>
        <li>Real-time updates via TrailBase subscriptions (INSERT/UPDATE events)</li>
        <li>No <code>activity_type</code> column needed - pure soft delete pattern</li>
        <li>Auto-refresh every 60 seconds to catch timeouts</li>
      </ul>
    </details>
  </div>
</main>

<style>
  main {
    max-width: 800px;
    margin: 0 auto;
    padding: 2rem;
    font-family: Arial, sans-serif;
  }

  .card {
    background: #f8f9fa;
    border-radius: 8px;
    padding: 1.5rem;
    box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);
  }

  h1 {
    text-align: center;
    color: #333;
  }

  h2 {
    color: #2c5aa0;
    font-size: 2.5rem;
    text-align: center;
    margin: 0.5rem 0;
  }

  p {
    margin: 0.5rem 0;
    color: #555;
  }

  .controls {
    margin-top: 1.5rem;
  }

  button {
    margin-right: 0.5rem;
    margin-bottom: 0.5rem;
    padding: 0.5rem 1rem;
    background-color: #007bff;
    color: white;
    border: none;
    border-radius: 4px;
    cursor: pointer;
  }

  button:hover:not(:disabled) {
    background-color: #0056b3;
  }

  button:disabled {
    background-color: #6c757d;
    cursor: not-allowed;
  }

  details {
    margin-top: 1.5rem;
    padding: 1rem;
    background-color: #e9ecef;
    border-radius: 4px;
  }

  summary {
    font-weight: bold;
    cursor: pointer;
  }

  .subscription-status {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    margin: 0.5rem 0;
    font-weight: 500;
  }

  .status-indicator {
    width: 12px;
    height: 12px;
    border-radius: 50%;
    display: inline-block;
  }

  .status-indicator.connected {
    background-color: #28a745;
    box-shadow: 0 0 8px rgba(40, 167, 69, 0.5);
    animation: pulse 2s infinite;
  }

  .status-indicator.disconnected {
    background-color: #dc3545;
  }

  @keyframes pulse {
    0%, 100% {
      opacity: 1;
    }
    50% {
      opacity: 0.5;
    }
  }
</style>
