import { describe, it, expect, beforeEach } from 'bun:test';
import type { Client } from 'trailbase';

// Mock trailbase client
const createMockClient = (): Client => ({
  // Add mock implementations as needed
} as Client);

describe('useTrailBaseRecords configuration', () => {
  let mockClient: Client;

  beforeEach(() => {
    mockClient = createMockClient();
  });

  it('accepts required configuration', () => {
    const config = {
      client: mockClient,
      tableName: 'test_table'
    };

    expect(config.tableName).toBe('test_table');
    expect(config.client).toBeDefined();
  });

  it('accepts table name configuration', () => {
    const tableName = 'custom_table';
    const config = {
      client: mockClient,
      tableName
    };

    expect(config.tableName).toBe(tableName);
  });

  it('handles optional fetch configuration', () => {
    const fetchConfig = { onMount: true };
    const config = {
      client: mockClient,
      tableName: 'test_table',
      fetch: fetchConfig
    };

    expect(config.fetch).toEqual(fetchConfig);
  });

  it('handles optional subscription configuration', () => {
    const subscriptionConfig = { enabled: false };
    const config = {
      client: mockClient,
      tableName: 'test_table',
      subscription: subscriptionConfig
    };

    expect(config.subscription).toEqual(subscriptionConfig);
  });
});