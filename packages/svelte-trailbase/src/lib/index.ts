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

// Main component for managing records with subscriptions
export { default as TrailBaseRecords } from './components/TrailBaseRecords.svelte';

// Core subscription class for direct control
export { TrailBaseSubscription } from './trailbase/subscription.svelte.js';
export type { SubscriptionOptions } from './trailbase/subscription.svelte.js';

// Composable hooks
export { useTrailBaseRecords } from './hooks/useTrailBaseRecords.svelte.js';
export { useSubscription } from './hooks/useSubscription.svelte.js';

// TypeScript types
export type {
	BaseRecord,
	FetchConfig,
	SubscriptionConfig,
	OptimisticConfig,
	TransformConfig,
	RecordsCallbacks,
	RecordsAPI,
	TrailBaseRecordsProps
} from './types/trailbase.js';
