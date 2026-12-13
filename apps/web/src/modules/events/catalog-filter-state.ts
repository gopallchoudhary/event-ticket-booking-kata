import {
  eventCategory,
  eventListQuery,
  type EventCategory,
} from "@repo/contracts";
import type { EventFilterInput } from "./events.api";

export type CatalogFilterDraft = {
  q: string;
  name: string;
  venue: string;
  minPrice: string;
  maxPrice: string;
  category: "" | EventCategory;
  fromLocal: string;
  toLocal: string;
  includePast: boolean;
};

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

/** Formats an ISO timestamp as YYYY-MM-DDTHH:mm in the local timezone for datetime-local inputs. */
export function formatIsoToLocalDateTimeInput(iso: string | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}T${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

/** Converts a datetime-local or ISO string to an ISO UTC string, returning null when invalid. */
function parseLocalDateInputToIso(value: string): string | null | undefined {
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
}

/** Creates UI draft values matching an active filter object. */
export function draftFromFilter(filter: EventFilterInput): CatalogFilterDraft {
  return {
    q: filter.q ?? "",
    name: filter.name ?? "",
    venue: filter.venue ?? "",
    minPrice: filter.minPrice ?? "",
    maxPrice: filter.maxPrice ?? "",
    category: filter.category ?? "",
    fromLocal: formatIsoToLocalDateTimeInput(filter.from),
    toLocal: formatIsoToLocalDateTimeInput(filter.to),
    includePast: Boolean(filter.includePast),
  };
}

/** Parses URLSearchParams into a safe EventFilterInput without throwing on tampered query parameters. */
export function parseSearchParamsToFilter(
  searchParams: URLSearchParams,
): EventFilterInput {
  const rawCategory = searchParams.get("category") ?? undefined;
  const parsedCategory = rawCategory
    ? eventCategory.safeParse(rawCategory)
    : undefined;

  const candidate: Record<string, string> = {};
  for (const key of [
    "q",
    "name",
    "venue",
    "minPrice",
    "maxPrice",
    "from",
    "to",
  ] as const) {
    const val = searchParams.get(key)?.trim();
    if (val) candidate[key] = val;
  }
  if (parsedCategory?.success) {
    candidate.category = parsedCategory.data;
  }
  if (searchParams.get("includePast") === "true") {
    candidate.includePast = "true";
  }

  const parsed = eventListQuery.safeParse(candidate);
  if (!parsed.success) {
    return {};
  }

  return {
    q: parsed.data.q,
    name: parsed.data.name,
    venue: parsed.data.venue,
    minPrice: parsed.data.minPrice,
    maxPrice: parsed.data.maxPrice,
    category: parsed.data.category,
    from: parsed.data.from?.toISOString(),
    to: parsed.data.to?.toISOString(),
    includePast: parsed.data.includePast,
  };
}

export type FilterValidationResult =
  { ok: true; filter: EventFilterInput } | { ok: false; message: string };

/** Validates filter inputs against @repo/contracts before syncing URL params or querying the API. */
export function validateCatalogFilterDraft(
  draft: CatalogFilterDraft,
): FilterValidationResult {
  const fromIso = parseLocalDateInputToIso(draft.fromLocal);
  if (fromIso === null) {
    return { ok: false, message: "Enter a valid start date and time." };
  }
  const toIso = parseLocalDateInputToIso(draft.toLocal);
  if (toIso === null) {
    return { ok: false, message: "Enter a valid end date and time." };
  }

  const candidate: Record<string, string> = {};
  if (draft.q.trim()) candidate.q = draft.q.trim();
  if (draft.name.trim()) candidate.name = draft.name.trim();
  if (draft.venue.trim()) candidate.venue = draft.venue.trim();
  if (draft.minPrice.trim()) candidate.minPrice = draft.minPrice.trim();
  if (draft.maxPrice.trim()) candidate.maxPrice = draft.maxPrice.trim();
  if (draft.category) candidate.category = draft.category;
  if (fromIso) candidate.from = fromIso;
  if (toIso) candidate.to = toIso;
  if (draft.includePast) candidate.includePast = "true";

  const parsed = eventListQuery.safeParse(candidate);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    if (
      issue &&
      (issue.path.includes("minPrice") || issue.path.includes("maxPrice"))
    ) {
      return {
        ok: false,
        message:
          "Price must be a nonnegative two-decimal amount (e.g. 25 or 19.50).",
      };
    }
    return {
      ok: false,
      message: issue?.message ?? "Please review your catalog filter values.",
    };
  }

  return {
    ok: true,
    filter: {
      q: parsed.data.q,
      name: parsed.data.name,
      venue: parsed.data.venue,
      minPrice: parsed.data.minPrice,
      maxPrice: parsed.data.maxPrice,
      category: parsed.data.category,
      from: parsed.data.from?.toISOString(),
      to: parsed.data.to?.toISOString(),
      includePast: parsed.data.includePast,
    },
  };
}
