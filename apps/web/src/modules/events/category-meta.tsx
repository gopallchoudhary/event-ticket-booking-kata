import type { EventCategory } from "@repo/contracts";
import { Badge } from "../../components/ui/Badge";
import { EVENT_CATEGORY_META } from "./category-meta.data";

/** Renders the static lucide category vector icon without external image URLs. */
export function CategoryIcon({
  category,
  className = "h-4 w-4",
}: {
  category: EventCategory;
  className?: string;
}) {
  const Icon = EVENT_CATEGORY_META[category].icon;
  return <Icon className={className} aria-hidden="true" />;
}

/** Renders a DESIGN.md pastel pill badge with static vector category icon. */
export function CategoryBadge({ category }: { category: EventCategory }) {
  const meta = EVENT_CATEGORY_META[category];
  return (
    <Badge tone={meta.tone} showDot>
      <CategoryIcon category={category} className="h-3.5 w-3.5" />
      <span>{meta.label}</span>
    </Badge>
  );
}
