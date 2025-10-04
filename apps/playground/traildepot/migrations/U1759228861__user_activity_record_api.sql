-- new database migration for user activity tracking with proper Trailbase record API structure

-- Create a table for tracking user activity that follows Trailbase's record API requirements
-- Trailbase record APIs require specific fields and types for full functionality
CREATE TABLE IF NOT EXISTS user_activity (
  id INTEGER PRIMARY KEY,             -- Trailbase requires TEXT primary key for record APIs
  user_id TEXT NOT NULL,           -- User identifier
  activity_type TEXT DEFAULT 'active',
  created_at INTEGER DEFAULT (strftime('%s', 'now')), -- Unix timestamp for efficiency
  updated_at INTEGER DEFAULT (strftime('%s', 'now')),
  ip_address TEXT,
  user_agent TEXT,
  metadata TEXT                    -- JSON data for additional info
) STRICT;

-- Create indexes for efficient querying
CREATE INDEX IF NOT EXISTS idx_user_activity_user_id ON user_activity (user_id);
CREATE INDEX IF NOT EXISTS idx_user_activity_created_at ON user_activity (created_at);
CREATE INDEX IF NOT EXISTS idx_user_activity_type ON user_activity (activity_type);