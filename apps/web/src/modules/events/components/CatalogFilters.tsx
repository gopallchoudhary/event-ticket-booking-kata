import type { EventCategory } from "@repo/contracts";
import { RotateCcw, Search } from "lucide-react";
import { type FormEvent, useState } from "react";
import { Button } from "../../../components/ui/Button";
import { Card } from "../../../components/ui/Card";
import { InputField } from "../../../components/ui/InputField";
import { inputBaseClasses } from "../../../components/ui/styles";
import {
  type CatalogFilterDraft,
  draftFromFilter,
  validateCatalogFilterDraft,
} from "../catalog-filter-state";
import { EVENT_CATEGORY_LIST } from "../category-meta.data";
import type { EventFilterInput } from "../events.api";

export type CatalogFiltersProps = {
  filter: EventFilterInput;
  onApplyFilter: (next: EventFilterInput) => void;
  onResetFilters?: () => void;
};

/** Interactive category pill tabs and contract-validated multi-criteria event filters. */
export function CatalogFilters({
  filter,
  onApplyFilter,
  onResetFilters,
}: CatalogFiltersProps) {
  const [draft, setDraft] = useState<CatalogFilterDraft>(() =>
    draftFromFilter(filter),
  );
  const [validationError, setValidationError] = useState<string | null>(null);

  const filterKey = JSON.stringify(filter);
  const [prevFilterKey, setPrevFilterKey] = useState(filterKey);
  if (filterKey !== prevFilterKey) {
    setPrevFilterKey(filterKey);
    setDraft(draftFromFilter(filter));
    setValidationError(null);
  }

  function applyCandidate(nextDraft: CatalogFilterDraft) {
    const result = validateCatalogFilterDraft(nextDraft);
    if (!result.ok) {
      setValidationError(result.message);
      return;
    }
    setValidationError(null);
    onApplyFilter(result.filter);
  }

  function handleCategorySelect(nextCategory: "" | EventCategory) {
    const nextDraft: CatalogFilterDraft = { ...draft, category: nextCategory };
    setDraft(nextDraft);
    applyCandidate(nextDraft);
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    applyCandidate(draft);
  }

  function handleReset() {
    setDraft(draftFromFilter({}));
    setValidationError(null);
    if (onResetFilters) {
      onResetFilters();
      return;
    }
    onApplyFilter({});
  }

  return (
    <section aria-label="Catalog filters" className="space-y-4">
      <div
        role="tablist"
        aria-label="Event categories"
        className="inline-flex max-w-full flex-wrap items-center gap-1 rounded-full border border-hairline bg-surface-soft p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={draft.category === ""}
          onClick={() => handleCategorySelect("")}
          className={`min-h-[40px] rounded-full px-4 py-2 text-[14px] font-medium leading-none transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
            draft.category === ""
              ? "bg-ink text-on-primary"
              : "text-muted active:text-ink"
          }`}
        >
          All
        </button>
        {EVENT_CATEGORY_LIST.map((cat) => {
          const selected = draft.category === cat.value;
          const Icon = cat.icon;
          return (
            <button
              key={cat.value}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => handleCategorySelect(cat.value)}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-4 py-2 text-[14px] font-medium leading-none transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                selected
                  ? "bg-ink text-on-primary"
                  : "text-muted active:text-ink"
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{cat.shortLabel}</span>
            </button>
          );
        })}
      </div>

      <Card surface="default" padding="compact">
        <form
          onSubmit={handleSubmit}
          aria-label="Filter events"
          noValidate
          className="space-y-4"
        >
          <div className="grid gap-4 md:grid-cols-3">
            <div className="space-y-1.5">
              <label
                htmlFor="filter-q"
                className="block text-[14px] font-medium text-ink"
              >
                Search events
              </label>
              <div className="relative">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted"
                  aria-hidden="true"
                />
                <input
                  id="filter-q"
                  type="search"
                  value={draft.q}
                  onChange={(e) => {
                    setDraft((prev) => ({ ...prev, q: e.target.value }));
                    setValidationError(null);
                  }}
                  placeholder="Title or venue keyword"
                  className={`${inputBaseClasses} pl-9`}
                />
              </div>
            </div>

            <InputField
              id="filter-name"
              label="Event name"
              type="text"
              value={draft.name}
              onChange={(e) => {
                setDraft((prev) => ({ ...prev, name: e.target.value }));
                setValidationError(null);
              }}
              placeholder="Exact or partial title"
            />

            <InputField
              id="filter-venue"
              label="Venue"
              type="text"
              value={draft.venue}
              onChange={(e) => {
                setDraft((prev) => ({ ...prev, venue: e.target.value }));
                setValidationError(null);
              }}
              placeholder="City hall, arena..."
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <InputField
              id="filter-min-price"
              label="Min price"
              type="text"
              inputMode="decimal"
              value={draft.minPrice}
              onChange={(e) => {
                setDraft((prev) => ({ ...prev, minPrice: e.target.value }));
                setValidationError(null);
              }}
              placeholder="0.00"
            />

            <InputField
              id="filter-max-price"
              label="Max price"
              type="text"
              inputMode="decimal"
              value={draft.maxPrice}
              onChange={(e) => {
                setDraft((prev) => ({ ...prev, maxPrice: e.target.value }));
                setValidationError(null);
              }}
              placeholder="250.00"
            />

            <InputField
              id="filter-from"
              label="From date"
              type="datetime-local"
              value={draft.fromLocal}
              onChange={(e) => {
                setDraft((prev) => ({ ...prev, fromLocal: e.target.value }));
                setValidationError(null);
              }}
            />

            <InputField
              id="filter-to"
              label="To date"
              type="datetime-local"
              value={draft.toLocal}
              onChange={(e) => {
                setDraft((prev) => ({ ...prev, toLocal: e.target.value }));
                setValidationError(null);
              }}
            />
          </div>

          {validationError ? (
            <p
              role="alert"
              className="rounded-md border border-error/40 bg-error/10 px-3 py-2 text-[14px] text-ink"
            >
              {validationError}
            </p>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-hairline pt-4">
            <label
              htmlFor="filter-include-past"
              className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 text-[14px] font-medium text-ink"
            >
              <input
                id="filter-include-past"
                type="checkbox"
                checked={draft.includePast}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    includePast: e.target.checked,
                  }))
                }
                className="h-4 w-4 rounded-xs border-hairline accent-ink"
              />
              <span>Include past events</span>
            </label>

            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" variant="secondary" onClick={handleReset}>
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>Reset filters</span>
              </Button>
              <Button type="submit" variant="primary">
                Apply filters
              </Button>
            </div>
          </div>
        </form>
      </Card>
    </section>
  );
}
