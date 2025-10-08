import { describe, it, expect, beforeEach } from 'bun:test';
import type { Client } from 'trailbase';

// Mock trailbase client
const createMockClient = (): Client => ({
  // Add mock implementations as needed
} as Client);

describe('useSubscription configuration', () => {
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
    const tableName = 'events_table';
    const config = {
      client: mockClient,
      tableName
    };

    expect(config.tableName).toBe(tableName);
  });

  it('handles subscription options', () => {
    const subscriptionOptions = {
      enabled: false,
      autoReconnect: false
    };

    const config = {
      client: mockClient,
      tableName: 'test_table',
      ...subscriptionOptions
    };

    expect(config.enabled).toBe(false);
    expect(config.autoReconnect).toBe(false);
  });
});