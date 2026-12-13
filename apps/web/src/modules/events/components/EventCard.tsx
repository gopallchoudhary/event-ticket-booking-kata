import type { EventDto } from "@repo/contracts";

export type EventCardProps = {
  event: EventDto;
};

export function EventCard({ event }: EventCardProps) {
  return <article aria-label={event.name}>Card pending</article>;
}
