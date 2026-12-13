BEGIN;
ALTER TABLE sessions
  ADD COLUMN "retiredRefreshTokenHashes" text[] NOT NULL DEFAULT '{}',
  ADD CONSTRAINT "sessions_active_not_retired_check" CHECK (NOT ("refreshTokenHash" = ANY("retiredRefreshTokenHashes")));
CREATE INDEX "sessions_retiredRefreshTokenHashes_idx" ON sessions USING GIN ("retiredRefreshTokenHashes");
COMMIT;
