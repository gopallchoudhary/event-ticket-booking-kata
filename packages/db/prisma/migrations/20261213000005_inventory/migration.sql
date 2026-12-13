BEGIN;
ALTER TABLE events ADD CONSTRAINT valid_inventory CHECK ("seatsAvailable" BETWEEN 0 AND "totalSeats");
CREATE INDEX active_events ON events("dateTime", id) WHERE "deletedAt" IS NULL;
COMMIT;
