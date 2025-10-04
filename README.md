# svelte-trailbase

Reactive TrailBase components and utilities for Svelte 5, featuring real-time subscriptions, optimistic updates, and type-safe CRUD operations.

## Installation

```bash
bun add svelte-trailbase
# or
npm install svelte-trailbase
# or
pnpm add svelte-trailbase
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
  <TrailBaseRecords<Todo>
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

- 🔄 **Real-time Subscriptions** - Automatically sync data changes across clients
- ⚡ **Optimistic Updates** - Instant UI feedback with automatic rollback on errors
- 🎯 **Type-Safe** - Full TypeScript support with generics
- 🎨 **Svelte 5 Runes** - Built with `$state`, `$derived`, and `$effect`
- 🧩 **Composable Hooks** - Use as components or composable hooks
- 🔌 **Auto-Reconnect** - Robust connection handling with exponential backoff
- 📊 **Loading States** - Granular loading indicators for all operations

## Documentation

See [packages/svelte-trailbase/README.md](packages/svelte-trailbase/README.md) for complete API documentation and examples.

## Development

This is a Bun workspace monorepo:

```bash
git clone https://github.com/imjlk/svelte-trailbase.git
cd svelte-trailbase
bun install

# Run playground (examples)
bun dev

# Build library
bun run build:lib

# Type check
bun run check
```

## Project Structure

- `packages/svelte-trailbase/` - Core library (NPM package)
- `apps/playground/` - Examples and demos

## Examples

The playground includes:
- Active User Tracker - Real-time user presence tracking
- Chat Room - Multi-room chat with real-time messages

See `apps/playground/` for running examples.

## License

MIT

## Contributing

Contributions welcome! Please open an issue or PR.
