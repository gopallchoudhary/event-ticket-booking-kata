import type { EventDto } from "@repo/contracts";
import { ArrowRight, Calendar, MapPin } from "lucide-react";
import { Link } from "react-router-dom";
import { Badge, type BadgeTone } from "../../../components/ui/Badge";
import { Card } from "../../../components/ui/Card";
import { buttonVariants } from "../../../components/ui/styles";
import { CategoryBadge } from "../category-meta";
import {
  EVENT_CATEGORY_META,
  formatEventDateTime,
} from "../category-meta.data";

export type EventCardProps = {
  event: EventDto;
};

function getSeatBadgeState(
  seatsAvailable: number,
  totalSeats: number,
): { tone: BadgeTone; label: string } {
  if (seatsAvailable === 0) {
    return { tone: "error", label: "Sold out" };
  }
  const lowThreshold = Math.max(5, Math.floor(totalSeats * 0.1));
  if (seatsAvailable <= lowThreshold) {
    return {
      tone: "warning",
      label: `${seatsAvailable} / ${totalSeats} seats left`,
    };
  }
  return {
    tone: "success",
    label: `${seatsAvailable} / ${totalSeats} seats left`,
  };
}

/** Displays a DESIGN.md event card with category pastel accent, monospace metadata, and capacity badge. */
export function EventCard({ event }: EventCardProps) {
  const meta = EVENT_CATEGORY_META[event.category];
  const seatState = getSeatBadgeState(event.seatsAvailable, event.totalSeats);

  return (
    <article className="flex h-full">
      <Card
        surface="default"
        padding="compact"
        className="flex w-full flex-col justify-between gap-5"
      >
        <div className="space-y-4">
          <div
            className={`h-1 w-full rounded-full ${meta.accentBarClass}`}
            aria-hidden="true"
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <CategoryBadge category={event.category} />
            <span className="text-code text-muted">{event.eventCode}</span>
          </div>

          <h3 className="text-title-md text-ink">{event.name}</h3>

          <dl className="space-y-2 text-[14px] text-body">
            <div className="flex items-start gap-2">
              <Calendar
                className="mt-0.5 h-4 w-4 shrink-0 text-muted"
                aria-hidden="true"
              />
              <div>
                <dt className="sr-only">Schedule</dt>
                <dd>{formatEventDateTime(event.dateTime)}</dd>
              </div>
            </div>
            <div className="flex items-start gap-2">
              <MapPin
                className="mt-0.5 h-4 w-4 shrink-0 text-muted"
                aria-hidden="true"
              />
              <div>
                <dt className="sr-only">Venue</dt>
                <dd>{event.venue}</dd>
              </div>
            </div>
          </dl>
        </div>

        <div className="space-y-4 border-t border-hairline pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-code font-medium text-ink">
              ${event.ticketPrice}
            </span>
            <Badge tone={seatState.tone} showDot>
              {seatState.label}
            </Badge>
          </div>

          <Link
            to={`/events/${event.id}`}
            className={buttonVariants("primary", "w-full justify-between")}
          >
            <span>View event</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </Card>
    </article>
  );
}
