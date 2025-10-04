# svelte-trailbase Playground

Examples and demos for svelte-trailbase.

## Running

From the repository root:

```bash
bun install
bun dev
```

Or from this directory:

```bash
cd apps/playground
bun install
bun dev
```

The development server will start at http://localhost:3000

## Examples

### Active User Tracker (`/`)

Demonstrates real-time user presence tracking:
- Tracks active users in real-time
- Auto-updates user activity every 30 seconds
- Shows connection status
- Example of optimistic updates with rollback

### Chat Room (`/chat/[roomId]`)

Multi-room chat application:
- Real-time message synchronization
- Multiple chat rooms
- Username persistence
- Message filtering by room
- Optimistic message creation

## TrailBase Setup

The playground uses a local TrailBase instance configured in `traildepot/`:

```bash
# Start TrailBase (in a separate terminal)
cd traildepot
trailbase dev
```

Configuration files:
- `traildepot/config.textproto` - TrailBase configuration
- `traildepot/migrations/` - Database migrations

## Development

### Adding New Examples

1. Create a new route in `src/routes/`
2. Use `svelte-trailbase` components or hooks
3. Update this README with the new example

### Project Structure

```
apps/playground/
├── src/
│   ├── lib/components/
│   │   ├── ui/              # shadcn-svelte components
│   │   ├── ActiveUserTracker.svelte
│   │   ├── ChatRoom.svelte
│   │   └── ...
│   ├── routes/
│   │   ├── +page.svelte     # Active User Tracker
│   │   └── chat/[roomId]/   # Chat Room
│   ├── app.html
│   └── app.css
├── traildepot/              # TrailBase instance
└── package.json
```

## Scripts

- `bun dev` - Start development server
- `bun build` - Build for production
- `bun preview` - Preview production build
- `bun check` - Run type checking
