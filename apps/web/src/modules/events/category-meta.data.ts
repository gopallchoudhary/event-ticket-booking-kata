import type { EventCategory } from "@repo/contracts";
import {
  Calendar,
  type LucideIcon,
  Mic2,
  Music,
  Sparkles,
  Trophy,
} from "lucide-react";
import type { BadgeTone } from "../../components/ui/Badge";

export type CategoryMeta = {
  value: EventCategory;
  label: string;
  shortLabel: string;
  tone: BadgeTone;
  accentBarClass: string;
  icon: LucideIcon;
};

export const EVENT_CATEGORY_META: Record<EventCategory, CategoryMeta> = {
  CONCERT: {
    value: "CONCERT",
    label: "Concert",
    shortLabel: "Concerts",
    tone: "orange",
    accentBarClass: "bg-badge-orange",
    icon: Music,
  },
  CONFERENCE: {
    value: "CONFERENCE",
    label: "Conference",
    shortLabel: "Conferences",
    tone: "violet",
    accentBarClass: "bg-badge-violet",
    icon: Mic2,
  },
  SPORTS: {
    value: "SPORTS",
    label: "Sports",
    shortLabel: "Sports",
    tone: "emerald",
    accentBarClass: "bg-badge-emerald",
    icon: Trophy,
  },
  THEATRE: {
    value: "THEATRE",
    label: "Theatre",
    shortLabel: "Theatre",
    tone: "pink",
    accentBarClass: "bg-badge-pink",
    icon: Sparkles,
  },
  OTHER: {
    value: "OTHER",
    label: "Other",
    shortLabel: "Other",
    tone: "neutral",
    accentBarClass: "bg-surface-strong",
    icon: Calendar,
  },
};

export const EVENT_CATEGORY_LIST: readonly CategoryMeta[] = [
  EVENT_CATEGORY_META.CONCERT,
  EVENT_CATEGORY_META.CONFERENCE,
  EVENT_CATEGORY_META.SPORTS,
  EVENT_CATEGORY_META.THEATRE,
  EVENT_CATEGORY_META.OTHER,
];

/** Formats an ISO timestamp consistently in human-readable form for cards and details. */
export function formatEventDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}
