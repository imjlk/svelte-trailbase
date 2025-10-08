/**
 * svelte-trailbase - Reactive TrailBase components and utilities for Svelte 5
 *
 * Features:
 * - Real-time subscriptions with auto-reconnect
 * - Optimistic updates with rollback
 * - Type-safe CRUD operations
 * - Client-side filtering, sorting, and transformation
 * - Granular loading states
 *
 * @packageDocumentation
 */

// Re-export from submodules for tree-shaking support
export { TrailBaseRecords } from './components/index.js';
export { TrailBaseSubscription } from './trailbase/index.js';
export { useTrailBaseRecords, useSubscription } from './hooks/index.js';

// TypeScript types
export type {
	BaseRecord,
	FetchConfig,
	SubscriptionConfig,
	OptimisticConfig,
	TransformConfig,
	RecordsCallbacks,
	RecordsAPI,
	TrailBaseRecordsProps,
	SubscriptionOptions
} from './types/trailbase.js';
