# svelte-trailbase

Reactive TrailBase components and utilities for Svelte 5, featuring real-time subscriptions, optimistic updates, and type-safe CRUD operations.

## Features

- 🔄 **Real-time Subscriptions** - Automatically sync data changes across clients
- ⚡ **Optimistic Updates** - Instant UI feedback with automatic rollback on errors
- 🎯 **Type-Safe** - Full TypeScript support with generics
- 🎨 **Svelte 5 Runes** - Built with `$state`, `$derived`, and `$effect`
- 🧩 **Composable** - Use as components or class instances
- 🔌 **Auto-Reconnect** - Robust connection handling with exponential backoff
- 📊 **Loading States** - Granular loading indicators for all operations
- 🛡️ **Error Handling** - Automatic rollback with error cause chains

## Installation

```bash
npm install svelte-trailbase
# or
pnpm add svelte-trailbase
# or
bun add svelte-trailbase
```

**Peer Dependencies:**

- `svelte@^5.0.0`
- `trailbase@^0.7.0`

## Quick Start

### 1. Setup TrailBase Client

```typescript
// src/lib/trailbase.ts
import { createTrailBaseClient } from 'svelte-trailbase';

export const client = createTrailBaseClient({
  url: 'http://localhost:4000'
});
```

### 2. Basic Usage

```svelte
<script lang="ts">
  import { TrailBaseRecords } from 'svelte-trailbase';
  import { client } from '$lib/trailbase';

  interface Todo {
    id: number;
    title: string;
    completed: boolean;
  }
</script>

<TrailBaseRecords<Todo>
  {client}
  tableName="todos"
>
  {#snippet children({ records, create, update, deleteRecord, isLoading })}
    <h1>Todos {#if isLoading}⏳{/if}</h1>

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
```

## API Reference

### `TrailBaseRecords<T, TTransformed>`

Generic component for managing TrailBase records with real-time subscriptions.

**Type Parameters:**

- `T` - The record type
- `TTransformed` - Type after transformation (defaults to `T[]`)

#### Props

| Prop                  | Type                             | Default      | Description                              |
| --------------------- | -------------------------------- | ------------ | ---------------------------------------- |
| `client`              | `Client`                         | **required** | TrailBase client instance                |
| `tableName`           | `string`                         | **required** | Name of the TrailBase table              |
| `fetchOnMount`        | `boolean`                        | `true`       | Fetch records when component mounts      |
| `fetchOnSubscribe`    | `boolean`                        | `false`      | Fetch records when subscription connects |
| `enableSubscription`  | `boolean`                        | `true`       | Enable real-time subscription            |
| `subscriptionFilters` | `FilterOrComposite[]`            | `[]`         | Server-side filters for subscription     |
| `autoReconnect`       | `boolean`                        | `true`       | Auto-reconnect on connection loss        |
| `maxRetries`          | `number`                         | `3`          | Max reconnection attempts                |
| `optimisticCreate`    | `boolean`                        | `true`       | Update UI immediately on create          |
| `optimisticUpdate`    | `boolean`                        | `true`       | Update UI immediately on update          |
| `optimisticDelete`    | `boolean`                        | `true`       | Update UI immediately on delete          |
| `filter`              | `(record: T) => boolean`         | -            | Client-side filter function              |
| `sort`                | `(a: T, b: T) => number`         | -            | Client-side sort function                |
| `transform`           | `(records: T[]) => TTransformed` | -            | Transform records array                  |
| `onRecordsChange`     | `(records: T[]) => void`         | -            | Callback on records change               |
| `onInsert`            | `(record: T) => void`            | -            | Callback on insert event                 |
| `onUpdate`            | `(record: T) => void`            | -            | Callback on update event                 |
| `onDelete`            | `(record: T) => void`            | -            | Callback on delete event                 |
| `verbose`             | `boolean`                        | `false`      | Enable debug logging                     |
| `children`            | `Snippet`                        | **required** | Svelte 5 snippet for rendering           |

#### Snippet Props

The `children` snippet receives an object with:

```typescript
{
  // Data
  records: T[];                   // All fetched records
  filteredRecords: T[];           // After client-side filter
  sortedRecords: T[];             // After client-side sort
  transformedData: TTransformed;  // After transform function

  // Status
  isSubscribed: boolean;          // Real-time subscription active
  status: string;                 // Connection status text
  lastUpdate: string;             // ISO timestamp of last update

  // Loading States
  isLoading: boolean;             // Any operation in progress
  isFetching: boolean;            // Fetching records
  isCreating: boolean;            // Creating record
  isUpdating: boolean;            // Updating record
  isDeleting: boolean;            // Deleting record

  // Actions
  refresh: () => Promise<void>;
  create: (data: Partial<T>) => Promise<string | number>;
  update: (id: string | number, data: Partial<T>) => Promise<void>;
  deleteRecord: (id: string | number) => Promise<void>;
}
```

## Examples

### Filtering and Sorting

```svelte
<script lang="ts">
  import { TrailBaseRecords } from 'svelte-trailbase';

  interface Message {
    id: number;
    user_id: string;
    text: string;
    created_at: number;
  }

  // Only show recent messages (last hour)
  function filterRecent(msg: Message) {
    const oneHourAgo = Date.now() / 1000 - 3600;
    return msg.created_at > oneHourAgo;
  }

  // Sort by newest first
  function sortByDate(a: Message, b: Message) {
    return b.created_at - a.created_at;
  }
</script>

<TrailBaseRecords<Message>
  {client}
  tableName="messages"
  filter={filterRecent}
  sort={sortByDate}
>
  {#snippet children({ sortedRecords, isSubscribed })}
    <div class="status">
      {isSubscribed ? '🟢 Live' : '🔴 Offline'}
    </div>

    {#each sortedRecords as msg (msg.id)}
      <div class="message">
        <strong>{msg.user_id}:</strong>
        <p>{msg.text}</p>
      </div>
    {/each}
  {/snippet}
</TrailBaseRecords>
```

### Data Transformation

Transform the records array into any shape you need:

```svelte
<script lang="ts">
  import { TrailBaseRecords } from 'svelte-trailbase';

  interface Message {
    id: number;
    user_id: string;
    text: string;
  }

  interface GroupedMessages {
    [userId: string]: Message[];
  }

  function groupByUser(messages: Message[]): GroupedMessages {
    return messages.reduce((acc, msg) => {
      if (!acc[msg.user_id]) acc[msg.user_id] = [];
      acc[msg.user_id].push(msg);
      return acc;
    }, {} as GroupedMessages);
  }
</script>

<TrailBaseRecords<Message, GroupedMessages>
  {client}
  tableName="messages"
  transform={groupByUser}
>
  {#snippet children({ transformedData })}
    {#each Object.entries(transformedData) as [userId, messages]}
      <div class="user-messages">
        <h3>{userId}</h3>
        {#each messages as msg (msg.id)}
          <p>{msg.text}</p>
        {/each}
      </div>
    {/each}
  {/snippet}
</TrailBaseRecords>
```

### Simple Aggregation

```svelte
<script lang="ts">
  import { TrailBaseRecords } from 'svelte-trailbase';

  interface Vote {
    id: number;
    option: string;
  }

  function countVotes(votes: Vote[]): number {
    return votes.length;
  }
</script>

<TrailBaseRecords<Vote, number>
  {client}
  tableName="votes"
  transform={countVotes}
>
  {#snippet children({ transformedData })}
    <h2>Total Votes: {transformedData}</h2>
  {/snippet}
</TrailBaseRecords>
```

### Server-side Filtering

Use TrailBase filters to reduce data transfer:

```svelte
<script lang="ts">
  import { TrailBaseRecords } from 'svelte-trailbase';
  import type { FilterOrComposite } from 'trailbase';

  const currentUserId = 'user123';

  const filters: FilterOrComposite[] = [
    { field: 'user_id', op: 'Eq', value: currentUserId }
  ];
</script>

<TrailBaseRecords
  {client}
  tableName="todos"
  subscriptionFilters={filters}
>
  {#snippet children({ records })}
    <!-- Only todos for currentUserId -->
    {#each records as todo (todo.id)}
      <div>{todo.title}</div>
    {/each}
  {/snippet}
</TrailBaseRecords>
```

### Optimistic Updates Control

```svelte
<TrailBaseRecords
  {client}
  tableName="posts"
  optimisticCreate={false}  <!-- Wait for subscription event -->
  optimisticUpdate={true}   <!-- Update immediately -->
  optimisticDelete={true}   <!-- Delete immediately -->
>
  {#snippet children({ records, create, update, deleteRecord })}
    <!--
      - create() waits for subscription event before showing in UI
      - update() shows changes immediately
      - deleteRecord() removes from UI immediately
    -->
  {/snippet}
</TrailBaseRecords>
```

### Loading States

```svelte
<script lang="ts">
  import { TrailBaseRecords } from 'svelte-trailbase';

  interface Todo {
    id: number;
    title: string;
  }
</script>

<TrailBaseRecords<Todo>
  {client}
  tableName="todos"
>
  {#snippet children({
    records,
    create,
    update,
    deleteRecord,
    isLoading,
    isFetching,
    isCreating,
    isUpdating,
    isDeleting
  })}
    <div class="header">
      <h1>Todos</h1>
      {#if isFetching}
        <span>🔄 Loading...</span>
      {:else if isCreating}
        <span>➕ Creating...</span>
      {:else if isUpdating}
        <span>✏️ Updating...</span>
      {:else if isDeleting}
        <span>🗑️ Deleting...</span>
      {/if}
    </div>

    {#each records as todo}
      <div class:opacity-50={isLoading}>
        <span>{todo.title}</span>
        <button onclick={() => update(todo.id, { title: 'Updated' })} disabled={isUpdating}>
          Edit
        </button>
        <button onclick={() => deleteRecord(todo.id)} disabled={isDeleting}>
          Delete
        </button>
      </div>
    {/each}

    <button onclick={() => create({ title: 'New' })} disabled={isCreating}>
      Add Todo
    </button>
  {/snippet}
</TrailBaseRecords>
```

### Event Callbacks

```svelte
<script lang="ts">
  import { TrailBaseRecords } from 'svelte-trailbase';

  interface Todo {
    id: number;
    title: string;
  }

  function handleInsert(todo: Todo) {
    console.log('New todo:', todo.title);
  }

  function handleUpdate(todo: Todo) {
    console.log('Updated:', todo.title);
  }

  function handleDelete(todo: Todo) {
    console.log('Deleted:', todo.title);
  }
</script>

<TrailBaseRecords<Todo>
  {client}
  tableName="todos"
  onInsert={handleInsert}
  onUpdate={handleUpdate}
  onDelete={handleDelete}
>
  {#snippet children({ records })}
    <!-- ... -->
  {/snippet}
</TrailBaseRecords>
```

## Advanced Usage

### TrailBaseSubscription Class

For direct control over subscriptions without the component wrapper:

```svelte
<script lang="ts">
  import { TrailBaseSubscription, createTrailBaseClient } from 'svelte-trailbase';

  interface Todo {
    id: number;
    title: string;
  }

  const client = createTrailBaseClient({ url: 'http://localhost:4000' });

  const subscription = new TrailBaseSubscription<Todo>({
    client,
    tableName: 'todos',
    autoReconnect: true,
    maxRetries: 5,
    verbose: true,
    onUpdate: (event) => {
      if ('Insert' in event) {
        console.log('New:', event.Insert);
      } else if ('Update' in event) {
        console.log('Updated:', event.Update);
      } else if ('Delete' in event) {
        console.log('Deleted:', event.Delete);
      }
    },
    onError: (error) => {
      console.error('Subscription error:', error);
    }
  });

  // Reactive state (Svelte 5 runes)
  const isConnected = $derived(subscription.connected);
  const lastEvent = $derived(subscription.lastEvent);
  const retryCount = $derived(subscription.retryCount);
</script>

<div>
  Status: {isConnected ? 'Connected' : 'Disconnected'}
  {#if retryCount > 0}
    (Retry {retryCount})
  {/if}
</div>

<button onclick={() => subscription.connect()}>Connect</button>
<button onclick={() => subscription.disconnect()}>Disconnect</button>
```

#### Subscription Options

```typescript
interface SubscriptionOptions {
  client: Client | null;
  tableName: string;
  filters?: FilterOrComposite[];    // Server-side filters
  autoReconnect?: boolean;          // Default: false
  maxRetries?: number;              // Default: 3
  retryDelayMs?: number;            // Default: 1000
  maxRetryDelayMs?: number;         // Default: 10000
  verbose?: boolean;                // Default: false
  onUpdate?: (event: Event) => void;
  onError?: (error: Error) => void;
}
```

## TypeScript

### With Auto-generated Types

```typescript
// src/types/index.ts (generated by trailbase-schema-cli)
export interface TodoSelect {
  id: number;
  title: string;
  completed: boolean;
  created_at: number;
}
```

```svelte
<script lang="ts">
  import type { TodoSelect } from '$lib/types';
  import { TrailBaseRecords } from 'svelte-trailbase';
  import { client } from '$lib/trailbase';
</script>

<TrailBaseRecords<TodoSelect>
  {client}
  tableName="todos"
>
  {#snippet children({ records })}
    <!-- Fully typed! -->
    {#each records as todo}
      <div>{todo.title}</div>
    {/each}
  {/snippet}
</TrailBaseRecords>
```

### Custom Types

```typescript
interface CustomTodo {
  id: number | string;  // Flexible ID
  title: string;
  metadata?: Record<string, any>;
}
```

```svelte
<TrailBaseRecords<CustomTodo>
  {client}
  tableName="todos"
>
  {#snippet children({ records })}
    {#each records as todo}
      <div>{todo.title}</div>
    {/each}
  {/snippet}
</TrailBaseRecords>
```

## Best Practices

### ✅ DO

**Server-side filtering for large datasets:**

```svelte
<TrailBaseRecords
  {client}
  tableName="items"
  subscriptionFilters={[{ field: 'status', op: 'Eq', value: 'active' }]}
>
  {#snippet children({ records })}
    {#each records as item}
      <div>{item.name}</div>
    {/each}
  {/snippet}
</TrailBaseRecords>
```

**Use transform for computed values:**

```svelte
<TrailBaseRecords
  {client}
  tableName="items"
  transform={(records) => records.filter(r => r.active).length}
>
  {#snippet children({ transformedData })}
    Count: {transformedData}
  {/snippet}
</TrailBaseRecords>
```

**Enable optimistic updates (default):**

```svelte
<TrailBaseRecords
  {client}
  tableName="todos"
  optimisticUpdate={true}  <!-- Instant feedback -->
>
  {#snippet children({ records, update })}
    {#each records as todo}
      <button onclick={() => update(todo.id, { completed: true })}>
        Complete
      </button>
    {/each}
  {/snippet}
</TrailBaseRecords>
```

### ❌ AVOID

**Client-side filtering for large datasets:**

```svelte
<!-- ❌ Inefficient: fetches all, filters in browser -->
<TrailBaseRecords
  {client}
  tableName="items"
  filter={(r) => r.user_id === currentUserId}
>
  {#snippet children({ records })}
    <!-- ... -->
  {/snippet}
</TrailBaseRecords>
```

**Computing in templates:**

```svelte
<!-- Recalculates every render -->
{#each records.filter(r => r.active) as record}
```

**Disabling subscriptions for "performance":**

```svelte
<!-- ❌ You lose real-time updates! -->
<TrailBaseRecords
  {client}
  tableName="items"
  enableSubscription={false}
>
  {#snippet children({ records })}
    <!-- ... -->
  {/snippet}
</TrailBaseRecords>
```

## Troubleshooting

### Subscription Not Connecting

**Enable verbose logging:**

```svelte
<TrailBaseRecords
  {client}
  tableName="items"
  verbose={true}
>
  {#snippet children({ records })}
    <!-- ... -->
  {/snippet}
</TrailBaseRecords>
```

Check console for:

```
[TrailBaseRecords:tableName] Setting up subscription
[TrailBaseRecords:tableName] Subscription established
```

### Data Not Updating

1. ✅ Verify `enableSubscription={true}` (default)
2. ✅ Check TrailBase server URL is correct
3. ✅ Verify table name matches server
4. ✅ Check subscription filters aren't too restrictive

### TypeScript Errors

```svelte
<!-- Use type assertions for complex transforms -->
<TrailBaseRecords<Todo, ComplexType>
  {client}
  tableName="todos"
  transform={(records) => transformFunction(records) as ComplexType}
>
  {#snippet children({ transformedData })}
    <!-- transformedData is typed as ComplexType -->
  {/snippet}
</TrailBaseRecords>
```

## How It Works

### Optimistic Updates with Rollback

When `optimisticCreate={true}` (default):

1. User calls `create({ title: 'Test' })`
2. **Immediately** added to local `records` state with temp ID
3. Server request sent asynchronously
4. On **success**: Temp ID replaced with real server ID
5. On **error**: Temp record removed (automatic rollback ✅)

When `optimisticUpdate={true}` (default):

1. User calls `update(id, { title: 'Updated' })`
2. **Immediately** updates local `records` state
3. Server request sent asynchronously
4. On **success**: Update confirmed
5. On **error**: Reverts to original state (automatic rollback ✅)

When `optimisticDelete={true}` (default):

1. User calls `deleteRecord(id)`
2. **Immediately** removes from local `records` state
3. Server request sent asynchronously
4. On **success**: Deletion confirmed
5. On **error**: Record restored (automatic rollback ✅)

**Error Handling Example:**

```svelte
<script lang="ts">
  async function handleCreate() {
    try {
      // Optimistically adds with temp ID
      await create({ title: 'Test' });
      // Success: temp ID → real ID
    } catch (error) {
      // Error: temp record auto-removed
      console.error('Create failed:', error);
      alert('Failed to create todo');
    }
  }
</script>
```

### Deduplication

The library automatically prevents duplicates when using optimistic updates:

```svelte
<!-- With optimisticCreate={true} -->
<button onclick={() => create({ title: 'New' })}>
  Add
</button>

<!-- Flow:
  1. Optimistically adds to records[] with temp_xyz ID
  2. Server creates record, returns real ID (e.g., 42)
  3. Temp record replaced with real ID
  4. Subscription sends Insert event with ID 42
  5. Event ignored (ID 42 already exists)
  6. No duplicate in UI ✅
-->
```

## Development

```bash
# Install dependencies
bun install

# Start dev server (with example)
bun run dev

# Build package
bun run package

# Type check
bun run check
```

## Example Page

See [src/routes/+page.svelte](src/routes/+page.svelte) for a complete working example with active user tracking.

## License

MIT

## Contributing

Contributions welcome! Please open an issue or PR.
