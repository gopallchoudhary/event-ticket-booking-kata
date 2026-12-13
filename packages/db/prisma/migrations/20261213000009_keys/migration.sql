BEGIN;
ALTER TABLE bookings ADD CONSTRAINT "bookings_userId_idempotencyKey_key" UNIQUE ("userId","idempotencyKey");
COMMIT;
