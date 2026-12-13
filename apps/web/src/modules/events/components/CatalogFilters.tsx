import type { EventFilterInput } from "../events.api";

export type CatalogFiltersProps = {
  filter: EventFilterInput;
  onApplyFilter: (next: EventFilterInput) => void;
  onResetFilters?: () => void;
};

export function CatalogFilters(_props: CatalogFiltersProps) {
  return (
    <section aria-label="Catalog filters">
      <p>Filters pending implementation</p>
    </section>
  );
}
