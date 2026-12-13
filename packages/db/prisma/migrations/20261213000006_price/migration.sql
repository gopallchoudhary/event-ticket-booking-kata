BEGIN;
-- A fixed-scale column would round the input before checking it.
CREATE FUNCTION valid_amount(amount numeric) RETURNS boolean IMMUTABLE STRICT LANGUAGE sql AS $$
  SELECT amount >= 0 AND amount < 'Infinity'::numeric AND scale(amount) <= 2
$$;
ALTER TABLE events ADD CONSTRAINT valid_price CHECK (valid_amount("ticketPrice"));
COMMIT;
