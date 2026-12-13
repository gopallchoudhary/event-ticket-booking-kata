BEGIN;
CREATE TYPE "Category" AS ENUM ('CONCERT','CONFERENCE','SPORTS','THEATRE','OTHER');
CREATE TABLE events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "eventCode" text NOT NULL, name text NOT NULL, venue text NOT NULL,
  category "Category" NOT NULL, "dateTime" timestamptz(3) NOT NULL,
  "ticketPrice" numeric NOT NULL,
  "totalSeats" integer NOT NULL, "seatsAvailable" integer NOT NULL,
  "createdAt" timestamptz(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" timestamptz(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deletedAt" timestamptz(3)
);
CREATE UNIQUE INDEX events_code_normalized ON events(lower(btrim("eventCode")));
CREATE TRIGGER touch_updated_at BEFORE UPDATE ON events FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
COMMIT;
