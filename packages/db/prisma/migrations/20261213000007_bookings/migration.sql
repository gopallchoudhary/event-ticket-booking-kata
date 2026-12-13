BEGIN;
CREATE TYPE "BookingStatus" AS ENUM ('CONFIRMED','CANCELLED');
CREATE TABLE bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "userId" uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  "eventId" uuid NOT NULL REFERENCES events(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  tickets integer NOT NULL CHECK (tickets > 0),
  "ticketUnitPrice" numeric NOT NULL, "totalPrice" numeric NOT NULL,
  status "BookingStatus" NOT NULL,
  "idempotencyKey" text NOT NULL,
  "cancelledAt" timestamptz(3),
  "bookedAt" timestamptz(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" timestamptz(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK ((status = 'CANCELLED') = ("cancelledAt" IS NOT NULL))
);
CREATE INDEX "bookings_userId_bookedAt_id_idx" ON bookings("userId","bookedAt",id);
CREATE INDEX "bookings_eventId_status_idx" ON bookings("eventId",status);
CREATE TRIGGER touch_updated_at BEFORE UPDATE ON bookings FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
COMMIT;
