CREATE TABLE guests (id TEXT PRIMARY KEY, token_hash TEXT NOT NULL UNIQUE, expires_at INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE masks (id TEXT PRIMARY KEY, guest_id TEXT NOT NULL, name TEXT NOT NULL, author TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX masks_created ON masks (created_at DESC, id DESC);
--> statement-breakpoint
CREATE TABLE rate_limits (key TEXT PRIMARY KEY, count INTEGER NOT NULL, reset_at INTEGER NOT NULL);
