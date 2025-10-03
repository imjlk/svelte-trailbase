-- Chat messages table for real-time messaging
-- Room ID is derived from URL path (e.g., /chat/general)

CREATE TABLE IF NOT EXISTS chat_messages (
  id BLOB PRIMARY KEY NOT NULL CHECK(is_uuid_v7(id)) DEFAULT (uuid_v7()),
  room_id TEXT NOT NULL,           -- Chat room identifier from URL
  user_id TEXT NOT NULL,           -- Message sender ID
  username TEXT NOT NULL,          -- Display name
  message TEXT NOT NULL,           -- Message content
  created_at INTEGER DEFAULT (strftime('%s', 'now'))  -- Unix timestamp
) STRICT;

-- Indexes for efficient querying
CREATE INDEX IF NOT EXISTS idx_chat_messages_room_id ON chat_messages(room_id);
CREATE INDEX IF NOT EXISTS idx_chat_messages_created_at ON chat_messages(created_at);
CREATE INDEX IF NOT EXISTS idx_chat_messages_room_created ON chat_messages(room_id, created_at);
