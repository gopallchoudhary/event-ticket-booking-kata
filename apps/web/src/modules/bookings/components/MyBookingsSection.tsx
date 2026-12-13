import type { BookingsApi } from "../bookings.api";

export type MyBookingsSectionProps = {
  bookingsApi: BookingsApi;
};

export function MyBookingsSection(_props: MyBookingsSectionProps) {
  return (
    <section aria-label="Booking history">
      <p>Bookings pending</p>
    </section>
  );
}
