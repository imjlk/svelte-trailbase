<script lang="ts">
  import "../app.css";
  import type { Client } from 'trailbase';
  import { createTrailBaseClient } from '$lib/trailbase';
  import ActiveUserTracker from '$lib/components/ActiveUserTracker.svelte';

  interface UserActivityRecord {
    id: string;
    user_id: string;
    created_at: number;
    updated_at: number;
    ip_address?: string | null;
    user_agent?: string | null;
    metadata?: any;
  }

  let client: Client | null = $state(null);
  let showRawExample = $state(false);

  // Initialize in browser only (skip SSR)
  if (typeof window !== 'undefined') {
    client = createTrailBaseClient({ url: 'http://localhost:4000' });
  }
</script>

<main>
  <h1>Trailbase Concurrent User Tracker</h1>

  <div class="card">
    {#if client}
      <ActiveUserTracker {client}>
        {#snippet children({ activeCount, status, lastUpdate, refresh })}
          <h2>Active Users: {activeCount}</h2>
          <p>Status: {status}</p>
          <p>Last update: {lastUpdate}</p>

          <div class="controls">
            <button onclick={refresh}>
              Refresh Count
            </button>
          </div>
        {/snippet}
      </ActiveUserTracker>
    {:else}
      <p>Initializing client...</p>
    {/if}

    <details>
      <summary>How This Works</summary>
      <p>
        Built with reusable TrailBase components:
      </p>
      <ul>
        <li><strong>TrailBaseRecords</strong>: Generic record subscription & CRUD</li>
        <li><strong>ActiveUserTracker</strong>: Heartbeat logic + active user filtering</li>
        <li>Real-time sync via TrailBase subscriptions (INSERT/UPDATE/DELETE)</li>
        <li>Each tab maintains heartbeat (4 min) to update <code>updated_at</code></li>
        <li>Active if <code>updated_at</code> within 5 minutes</li>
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
