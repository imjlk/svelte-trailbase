import { initClient, type Client } from 'trailbase';

export interface TrailBaseConfig {
  url: string;
}

/**
 * Initialize TrailBase client with the given configuration
 * Should only be called in browser environment
 */
export function createTrailBaseClient(config: TrailBaseConfig): Client {
  console.log('Creating TrailBase client with config:', config);
  if (typeof window === 'undefined') {
    throw new Error('TrailBase client can only be initialized in browser environment');
  }

  return initClient(config.url);
}

/**
 * Create TrailBase client safely (returns null if in SSR)
 */
export function createTrailBaseClientSafe(config: TrailBaseConfig): Client | null {
  if (typeof window === 'undefined') {
    return null;
  }

  return initClient(config.url);
}
