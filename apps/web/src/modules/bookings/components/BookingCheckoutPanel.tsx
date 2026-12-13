import type { EventDto, Profile } from "@repo/contracts";
import type { BookingsApi } from "../bookings.api";

export type BookingCheckoutPanelProps = {
  event: EventDto;
  user: Profile;
  bookingsApi: BookingsApi;
};

export function BookingCheckoutPanel(_props: BookingCheckoutPanelProps) {
  return (
    <div>
      <p>Checkout pending</p>
    </div>
  );
}
