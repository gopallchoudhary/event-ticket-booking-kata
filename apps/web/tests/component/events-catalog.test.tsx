import type { EventDto } from "@repo/contracts";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { useMemo } from "react";
import { MemoryRouter, useLocation, useSearchParams } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { createApiClient } from "../../src/lib/api-client";
import { CatalogFilters } from "../../src/modules/events/components/CatalogFilters";
import {
  createEventsApi,
  type EventFilterInput,
  serializeEventFilterParams,
} from "../../src/modules/events/events.api";
import { useEventsQuery } from "../../src/modules/events/events.queries";
import { apiUrl, setupMswServer } from "../helpers/msw";

const sampleEvent: EventDto = {
  id: "11111111-1111-4111-8111-111111111111",
  eventCode: "CONF-2026-01",
  name: "Distributed Systems Conf",
  venue: "Main Auditorium",
  category: "CONFERENCE",
  dateTime: "2026-12-20T18:00:00.000Z",
  ticketPrice: "49.50",
  totalSeats: 120,
  seatsAvailable: 42,
  createdAt: "2026-12-01T10:00:00.000Z",
  updatedAt: "2026-12-01T10:00:00.000Z",
};

const server = setupMswServer();

function searchParamsToFilter(params: URLSearchParams): EventFilterInput {
  const category = params.get("category") ?? undefined;
  return {
    q: params.get("q") ?? undefined,
    name: params.get("name") ?? undefined,
    venue: params.get("venue") ?? undefined,
    minPrice: params.get("minPrice") ?? undefined,
    maxPrice: params.get("maxPrice") ?? undefined,
    category: category ? (category as EventFilterInput["category"]) : undefined,
    from: params.get("from") ?? undefined,
    to: params.get("to") ?? undefined,
    includePast: params.get("includePast") === "true",
  };
}

function FilterHarness() {
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const filter = searchParamsToFilter(searchParams);
  const api = useMemo(() => createEventsApi(createApiClient()), []);
  const query = useEventsQuery(api, filter);

  return (
    <div>
      <CatalogFilters
        filter={filter}
        onApplyFilter={(next) => {
          setSearchParams(
            new URLSearchParams(serializeEventFilterParams(next)),
          );
        }}
        onResetFilters={() => setSearchParams(new URLSearchParams())}
      />
      <div data-testid="location-search">{location.search}</div>
      <div data-testid="result-count">{query.data?.length ?? 0}</div>
    </div>
  );
}

function renderFilters(initialEntry = "/events") {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <FilterHarness />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("CatalogFilters and URL sync", () => {
  it("switches category pill tabs, combines literal/range/date/includePast filters, and syncs URL params", async () => {
    const user = userEvent.setup();
    const requests: URL[] = [];

    server.use(
      http.get(apiUrl("/events"), ({ request }) => {
        requests.push(new URL(request.url));
        return HttpResponse.json({ events: [sampleEvent] });
      }),
    );

    renderFilters("/events");

    await waitFor(() => expect(requests.length).toBeGreaterThanOrEqual(1));

    await user.click(screen.getByRole("tab", { name: /conferences/i }));
    await waitFor(() =>
      expect(screen.getByTestId("location-search").textContent).toContain(
        "category=CONFERENCE",
      ),
    );

    await user.type(screen.getByLabelText(/search events/i), "Systems");
    await user.type(screen.getByLabelText(/event name/i), "Distributed");
    await user.type(screen.getByLabelText(/venue/i), "Main Auditorium");
    await user.type(screen.getByLabelText(/min price/i), "10");
    await user.type(screen.getByLabelText(/max price/i), "95.5");
    await user.type(screen.getByLabelText(/from date/i), "2026-12-19T09:00");
    await user.type(screen.getByLabelText(/to date/i), "2026-12-22T21:00");
    await user.click(screen.getByLabelText(/include past events/i));
    await user.click(screen.getByRole("button", { name: /apply filters/i }));

    await waitFor(() => {
      const search = screen.getByTestId("location-search").textContent ?? "";
      expect(search).toContain("category=CONFERENCE");
      expect(search).toContain("q=Systems");
      expect(search).toContain("name=Distributed");
      expect(search).toContain("venue=Main+Auditorium");
      expect(search).toContain("minPrice=10.00");
      expect(search).toContain("maxPrice=95.50");
      expect(search).toContain("includePast=true");
      expect(search).toContain("from=");
      expect(search).toContain("to=");
    });

    const latest = requests.at(-1)!;
    expect(latest.searchParams.get("from")).toBe(
      new Date("2026-12-19T09:00").toISOString(),
    );
    expect(latest.searchParams.get("to")).toBe(
      new Date("2026-12-22T21:00").toISOString(),
    );
  });

  it("restores active filter inputs from initial URL search parameters", async () => {
    server.use(
      http.get(apiUrl("/events"), () =>
        HttpResponse.json({ events: [sampleEvent] }),
      ),
    );

    renderFilters(
      "/events?category=SPORTS&q=Derby&minPrice=0.00&maxPrice=0.00&includePast=true",
    );

    await waitFor(() =>
      expect(screen.getByTestId("result-count")).toHaveTextContent("1"),
    );

    expect(screen.getByRole("tab", { name: /sports/i })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByLabelText(/search events/i)).toHaveValue("Derby");
    expect(screen.getByLabelText(/min price/i)).toHaveValue("0.00");
    expect(screen.getByLabelText(/max price/i)).toHaveValue("0.00");
    expect(screen.getByLabelText(/include past events/i)).toBeChecked();
  });

  it("rejects invalid prices and reversed ranges locally while allowing zero and equal bounds", async () => {
    const user = userEvent.setup();
    const requests: URL[] = [];

    server.use(
      http.get(apiUrl("/events"), ({ request }) => {
        requests.push(new URL(request.url));
        return HttpResponse.json({ events: [sampleEvent] });
      }),
    );

    renderFilters("/events");
    await waitFor(() => expect(requests).toHaveLength(1));

    await user.type(screen.getByLabelText(/min price/i), "25");
    await user.type(screen.getByLabelText(/max price/i), "10");
    await user.click(screen.getByRole("button", { name: /apply filters/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /minimum price/i,
    );
    expect(requests).toHaveLength(1);

    await user.clear(screen.getByLabelText(/min price/i));
    await user.clear(screen.getByLabelText(/max price/i));
    await user.type(screen.getByLabelText(/max price/i), "10.125");
    await user.click(screen.getByRole("button", { name: /apply filters/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/two-decimal/i);
    expect(requests).toHaveLength(1);

    await user.clear(screen.getByLabelText(/max price/i));
    await user.type(screen.getByLabelText(/from date/i), "2026-12-25T10:00");
    await user.type(screen.getByLabelText(/to date/i), "2026-12-20T10:00");
    await user.click(screen.getByRole("button", { name: /apply filters/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/date range/i);
    expect(requests).toHaveLength(1);

    await user.clear(screen.getByLabelText(/from date/i));
    await user.clear(screen.getByLabelText(/to date/i));
    await user.type(screen.getByLabelText(/min price/i), "20");
    await user.type(screen.getByLabelText(/max price/i), "20");
    await user.click(screen.getByRole("button", { name: /apply filters/i }));

    await waitFor(() => expect(requests).toHaveLength(2));
    expect(requests[1]!.searchParams.get("minPrice")).toBe("20.00");
    expect(requests[1]!.searchParams.get("maxPrice")).toBe("20.00");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    await user.clear(screen.getByLabelText(/min price/i));
    await user.clear(screen.getByLabelText(/max price/i));
    await user.type(screen.getByLabelText(/max price/i), "0");
    await user.click(screen.getByRole("button", { name: /apply filters/i }));

    await waitFor(() => expect(requests).toHaveLength(3));
    expect(requests[2]!.searchParams.get("maxPrice")).toBe("0.00");
  });
});
