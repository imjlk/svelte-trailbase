# svelte-trailbase

Reactive TrailBase components and utilities for Svelte 5.

## Installation

```bash
bun add svelte-trailbase trailbase
# or
npm install svelte-trailbase trailbase
```

**Peer Dependencies:**

- `svelte@^5.0.0`
- `trailbase@^0.7.0`

## Quick Start

```svelte
<script lang="ts">
  import { browser } from '$app/environment';
  import { initClient, type Client } from 'trailbase';
  import { TrailBaseRecords } from 'svelte-trailbase';

  let client: Client | null = $state(null);

  if (browser) {
    client = initClient('http://localhost:4000');
  }

  interface Todo {
    id: number;
    title: string;
    completed: boolean;
  }
</script>

{#if client}
  <TrailBaseRecords
    {client}
    tableName="todos"
    fetch={{ onMount: true }}
    subscription={{ enabled: true }}
  >
    {#snippet children({ records, create, update, deleteRecord })}
      {#each records as todo}
        <div>
          <input
            type="checkbox"
            checked={todo.completed}
            onchange={() => update(todo.id, { completed: !todo.completed })}
          />
          <span>{todo.title}</span>
          <button onclick={() => deleteRecord(todo.id)}>Delete</button>
        </div>
      {/each}

      <button onclick={() => create({ title: 'New Todo', completed: false })}>
        Add Todo
      </button>
    {/snippet}
  </TrailBaseRecords>
{/if}
```

## Features

- 🔄 **Real-time Subscriptions** - Auto-sync with TrailBase using WebSocket subscriptions
- ⚡ **Optimistic Updates** - Instant UI updates with automatic rollback on errors
- 🎯 **Type-Safe** - Full TypeScript support with generics
- 🎨 **Svelte 5 Runes** - Built with `$state`, `$derived`, and `$effect`
- 🧩 **Composable Hooks** - Use as components or composable hooks
- 🔌 **Auto-Reconnect** - Robust connection handling
- 📊 **Loading States** - Granular loading indicators

## API Reference

### TrailBaseRecords Component

#### Props

| Prop           | Type                 | Description                          |
| -------------- | -------------------- | ------------------------------------ |
| `client`       | `Client`             | TrailBase client instance (required) |
| `tableName`    | `string`             | Table name (required)                |
| `fetch`        | `FetchConfig`        | Fetch configuration                  |
| `subscription` | `SubscriptionConfig` | Subscription configuration           |
| `optimistic`   | `OptimisticConfig`   | Optimistic updates configuration     |
| `transforms`   | `TransformConfig`    | Client-side transforms               |
| `callbacks`    | `RecordsCallbacks`   | Event callbacks                      |
| `verbose`      | `boolean`            | Enable debug logging                 |

#### FetchConfig

```typescript
{
  onMount?: boolean;              // Fetch on mount (default: true)
  onSubscribe?: boolean;          // Fetch when subscription connects
  filters?: FilterOrComposite[];  // Server-side filters
}
```

#### SubscriptionConfig

```typescript
{
  enabled?: boolean;              // Enable subscription (default: true)
  filters?: FilterOrComposite[];  // Server-side filters
  autoReconnect?: boolean;        // Auto-reconnect (default: true)
  maxRetries?: number;            // Max retries (default: 3)
}
```

#### OptimisticConfig

```typescript
{
  create?: boolean;  // Optimistic creates (default: true)
  update?: boolean;  // Optimistic updates (default: true)
  delete?: boolean;  // Optimistic deletes (default: true)
}
```

#### TransformConfig

```typescript
{
  filter?: (record: T) => boolean;     // Client-side filter
  sort?: (a: T, b: T) => number;       // Client-side sort
  transform?: (records: T[]) => any;   // Transform records
}
```

#### RecordsCallbacks

```typescript
{
  onInsert?: (record: T) => void;
  onUpdate?: (record: T) => void;
  onDelete?: (record: T) => void;
  onError?: (error: Error) => void;
}
```

#### Snippet Props

```typescript
{
  records: T[];
  sortedRecords: T[];         // After transforms.sort
  isLoading: boolean;
  isFetching: boolean;
  isCreating: boolean;
  isUpdating: boolean;
  isDeleting: boolean;
  isSubscribed: boolean;
  status: string;

  // Actions
  create: (data: Partial<T>) => Promise<string | number>;
  update: (id: string | number, data: Partial<T>) => Promise<void>;
  deleteRecord: (id: string | number) => Promise<void>;
  fetchRecords: () => Promise<void>;
}
```

## Examples

### Real-time Chat Room

```svelte
<script lang="ts">
  import type { Client, FilterOrComposite } from 'trailbase';
  import { TrailBaseRecords } from 'svelte-trailbase';

  interface ChatMessage {
    id: string | number;
    room_id: string;
    username: string;
    message: string;
    created_at: number;
  }

  interface Props {
    client: Client;
    roomId: string;
  }

  let { client, roomId }: Props = $props();

  // Reactive filters - updates when roomId changes
  const roomFilters = $derived<FilterOrComposite[]>([
    { column: 'room_id', op: 'equal', value: roomId }
  ]);

  function sortByTime(a: ChatMessage, b: ChatMessage) {
    return a.created_at - b.created_at;
  }
</script>

<TrailBaseRecords<ChatMessage>
  {client}
  tableName="chat_messages"
  fetch={{ onMount: true, filters: roomFilters }}
  subscription={{ enabled: true, filters: roomFilters }}
  optimistic={{ create: true }}
  transforms={{ sort: sortByTime }}
  callbacks={{
    onInsert: (msg) => console.log('New message:', msg),
    onError: (err) => console.error('Error:', err)
  }}
>
  {#snippet children({ sortedRecords, create, isCreating })}
    <div class="messages">
      {#each sortedRecords as message}
        <div class="message">
          <strong>{message.username}:</strong>
          <p>{message.message}</p>
        </div>
      {/each}
    </div>

    <form onsubmit={(e) => {
      e.preventDefault();
      const form = e.currentTarget;
      const text = new FormData(form).get('text') as string;
      create({
        room_id: roomId,
        message: text,
        created_at: Math.floor(Date.now() / 1000)
      });
      form.reset();
    }}>
      <input name="text" required disabled={isCreating} />
      <button type="submit" disabled={isCreating}>Send</button>
    </form>
  {/snippet}
</TrailBaseRecords>
```

### Active User Tracking

```svelte
<script lang="ts">
  import { browser } from '$app/environment';
  import type { Client } from 'trailbase';
  import { TrailBaseRecords } from 'svelte-trailbase';

  interface UserActivity {
    id: string | number;
    user_id: string;
    last_seen: number;
  }

  let { client }: { client: Client } = $props();

  const userId = browser ? localStorage.getItem('user_id') : '';
  let currentRecordId = $state<string | number | null>(null);
  let updateRecord = $state<((id: string | number, data: Partial<UserActivity>) => Promise<void>) | null>(null);

  // Update every 30 seconds
  $effect(() => {
    if (!browser || !currentRecordId || !updateRecord) return;

    const interval = setInterval(() => {
      updateRecord(currentRecordId, {
        last_seen: Math.floor(Date.now() / 1000)
      });
    }, 30000);

    return () => clearInterval(interval);
  });

  function isActive(record: UserActivity) {
    const now = Math.floor(Date.now() / 1000);
    return now - record.last_seen < 60;
  }
</script>

<TrailBaseRecords<UserActivity>
  {client}
  tableName="user_activity"
  fetch={{ onMount: true }}
  subscription={{ enabled: true }}
  transforms={{ filter: isActive }}
>
  {#snippet children({ sortedRecords, create, update })}
    {#if browser && !currentRecordId}
      {(async () => {
        const id = await create({
          user_id: userId,
          last_seen: Math.floor(Date.now() / 1000)
        });
        currentRecordId = id;
        updateRecord = update;
      })()}
    {/if}

    <div>
      <h3>Active Users: {sortedRecords.length}</h3>
      {#each sortedRecords as user}
        <div>{user.user_id}</div>
      {/each}
    </div>
  {/snippet}
</TrailBaseRecords>
```

### Server-side Filtering

```svelte
<script lang="ts">
  import type { Client, FilterOrComposite } from 'trailbase';
  import { TrailBaseRecords } from 'svelte-trailbase';

  let { client }: { client: Client } = $props();

  const filters: FilterOrComposite[] = [
    { column: 'status', op: 'equal', value: 'active' },
    { column: 'priority', op: 'greater_than', value: 5 }
  ];
</script>

<TrailBaseRecords
  {client}
  tableName="tasks"
  fetch={{ onMount: true, filters }}
  subscription={{ enabled: true, filters }}
>
  {#snippet children({ records })}
    {#each records as task}
      <div>{task.title}</div>
    {/each}
  {/snippet}
</TrailBaseRecords>
```

## Composable Hooks

### useTrailBaseRecords

```svelte
<script lang="ts">
  import type { Client } from 'trailbase';
  import { useTrailBaseRecords } from 'svelte-trailbase';

  let { client }: { client: Client } = $props();

  const store = useTrailBaseRecords({
    client,
    tableName: 'todos',
    fetch: { onMount: true },
    optimistic: { create: true, update: true, delete: true }
  });

  // Reactive access (don't destructure!)
  const records = $derived(store.records);
  const isLoading = $derived(store.isLoading);
</script>

<div>
  {#each records as todo}
    <div>{todo.title}</div>
  {/each}

  <button onclick={() => store.create({ title: 'New' })}>
    Add
  </button>
</div>
```

### useSubscription

```svelte
<script lang="ts">
  import type { Client } from 'trailbase';
  import { useSubscription } from 'svelte-trailbase';

  let { client }: { client: Client } = $props();

  const subscription = useSubscription({
    client,
    tableName: 'messages',
    config: {
      enabled: true,
      autoReconnect: true
    },
    onUpdate: (event) => {
      if ('Insert' in event) console.log('New:', event.Insert);
      if ('Update' in event) console.log('Updated:', event.Update);
      if ('Delete' in event) console.log('Deleted:', event.Delete);
    },
    onError: (error) => console.error('Subscription error:', error)
  });

  const connected = $derived(subscription.connected);
</script>

<div class:online={connected}>
  {connected ? 'Connected' : 'Disconnected'}
</div>
```

## License

MIT
