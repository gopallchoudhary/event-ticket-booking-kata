BEGIN;
ALTER TABLE bookings
  ADD CONSTRAINT valid_unit_price CHECK (valid_amount("ticketUnitPrice")),
  ADD CONSTRAINT valid_total CHECK (valid_amount("totalPrice")),
  ADD CONSTRAINT exact_total CHECK ("totalPrice" = tickets * "ticketUnitPrice");
COMMIT;
