import {
  addSeats,
  createEvent,
  type EventCategory,
  type EventDto,
  updateEvent,
} from "@repo/contracts";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { type FormEvent, useState } from "react";
import { Badge } from "../../../components/ui/Badge";
import { Button } from "../../../components/ui/Button";
import { Card } from "../../../components/ui/Card";
import { ConfirmActionPanel } from "../../../components/ui/ConfirmActionPanel";
import { InputField } from "../../../components/ui/InputField";
import { SelectField } from "../../../components/ui/SelectField";
import { getApiErrorMessage } from "../../../lib/api-error";
import { formatIsoToLocalDateTimeInput } from "../catalog-filter-state";
import { CategoryBadge } from "../category-meta";
import {
  EVENT_CATEGORY_LIST,
  formatEventDateTime,
} from "../category-meta.data";
import type { EventsApi, UpdateEventPayload } from "../events.api";
import {
  useAddSeatsMutation,
  useCreateEventMutation,
  useDeleteEventMutation,
  useEventsQuery,
  useUpdateEventMutation,
} from "../events.queries";

export type AdminEventsWorkspaceProps = {
  eventsApi: EventsApi;
};

type RosterTab = "ALL" | "UPCOMING" | "PAST";

type EventFormDraft = {
  eventCode: string;
  name: string;
  venue: string;
  category: EventCategory;
  dateTimeLocal: string;
  ticketPrice: string;
  totalSeats: string;
};

const emptyCreateDraft: EventFormDraft = {
  eventCode: "",
  name: "",
  venue: "",
  category: "CONFERENCE",
  dateTimeLocal: "",
  ticketPrice: "",
  totalSeats: "",
};

function parseFutureLocalDate(localValue: string): string | null {
  const trimmed = localValue.trim();
  if (!trimmed) return null;
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime()) || parsed.getTime() <= Date.now()) {
    return null;
  }
  return parsed.toISOString();
}

function AdminEventRow({
  event,
  eventsApi,
  isPast,
}: {
  event: EventDto;
  eventsApi: EventsApi;
  isPast: boolean;
}) {
  const updateMutation = useUpdateEventMutation(eventsApi);
  const addSeatsMutation = useAddSeatsMutation(eventsApi);
  const deleteMutation = useDeleteEventMutation(eventsApi);

  const [editing, setEditing] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [seatsInput, setSeatsInput] = useState("");
  const [rowError, setRowError] = useState<string | null>(null);
  const [rowStatus, setRowStatus] = useState<string | null>(null);

  const [editCode, setEditCode] = useState(event.eventCode);
  const [editName, setEditName] = useState(event.name);
  const [editVenue, setEditVenue] = useState(event.venue);
  const [editCategory, setEditCategory] = useState<EventCategory>(
    event.category,
  );
  const [editDateLocal, setEditDateLocal] = useState(() =>
    formatIsoToLocalDateTimeInput(event.dateTime),
  );
  const [editPrice, setEditPrice] = useState(event.ticketPrice);
  const [editError, setEditError] = useState<string | null>(null);

  function openEdit() {
    setEditCode(event.eventCode);
    setEditName(event.name);
    setEditVenue(event.venue);
    setEditCategory(event.category);
    setEditDateLocal(formatIsoToLocalDateTimeInput(event.dateTime));
    setEditPrice(event.ticketPrice);
    setEditError(null);
    setRowError(null);
    setRowStatus(null);
    setEditing(true);
  }

  async function handleSaveMetadata(formEvent: FormEvent) {
    formEvent.preventDefault();
    setEditError(null);
    setRowStatus(null);

    const diff: UpdateEventPayload = {};
    if (editCode.trim() !== event.eventCode) diff.eventCode = editCode.trim();
    if (editName.trim() !== event.name) diff.name = editName.trim();
    if (editVenue.trim() !== event.venue) diff.venue = editVenue.trim();
    if (editCategory !== event.category) diff.category = editCategory;
    if (editPrice.trim() !== event.ticketPrice) {
      diff.ticketPrice = editPrice.trim();
    }

    const originalLocal = formatIsoToLocalDateTimeInput(event.dateTime);
    if (editDateLocal.trim() !== originalLocal) {
      const futureIso = parseFutureLocalDate(editDateLocal);
      if (!futureIso) {
        setEditError("Updated event date and time must be in the future.");
        return;
      }
      diff.dateTime = futureIso;
    }

    const parsed = updateEvent.safeParse(diff);
    if (!parsed.success) {
      setEditError(
        parsed.error.issues[0]?.message ??
          "Change at least one valid metadata field before saving.",
      );
      return;
    }

    try {
      await updateMutation.mutateAsync({ id: event.id, input: diff });
      setEditing(false);
      setRowStatus("Event metadata updated.");
    } catch (error) {
      setEditError(getApiErrorMessage(error, "Unable to update event."));
    }
  }

  async function handleAddSeats(formEvent: FormEvent) {
    formEvent.preventDefault();
    setRowError(null);
    setRowStatus(null);

    const trimmed = seatsInput.trim();
    if (!/^\d+$/.test(trimmed)) {
      setRowError("Additional seats must be a positive whole number.");
      return;
    }

    const parsed = addSeats.safeParse({ quantity: Number(trimmed) });
    if (!parsed.success) {
      setRowError("Additional seats must be a positive whole number.");
      return;
    }

    try {
      await addSeatsMutation.mutateAsync({
        id: event.id,
        quantity: parsed.data.quantity,
      });
      setSeatsInput("");
      setRowStatus("Seat capacity updated.");
    } catch (error) {
      setRowError(getApiErrorMessage(error, "Unable to add seats."));
    }
  }

  async function handleConfirmDelete() {
    setRowError(null);
    setRowStatus(null);
    try {
      await deleteMutation.mutateAsync(event.id);
      setConfirmingDelete(false);
    } catch (error) {
      setConfirmingDelete(false);
      setRowError(getApiErrorMessage(error, "Unable to delete event."));
    }
  }

  return (
    <Card
      surface="default"
      padding="featured"
      data-testid={`admin-event-${event.id}`}
      className="space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <CategoryBadge category={event.category} />
            <span className="text-code text-muted">{event.eventCode}</span>
            <Badge tone={isPast ? "neutral" : "success"} showDot={!isPast}>
              {isPast ? "Past / started" : "Upcoming"}
            </Badge>
          </div>
          <h3 className="text-title-md">{event.name}</h3>
          <p className="text-[14px] text-body">
            {event.venue} &bull; {formatEventDateTime(event.dateTime)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <span className="text-code font-medium text-ink">
            ${event.ticketPrice}
          </span>
          <Badge tone={event.seatsAvailable === 0 ? "warning" : "neutral"}>
            <span className="text-code">
              {event.seatsAvailable} / {event.totalSeats} seats
            </span>
          </Badge>
        </div>
      </div>

      {rowStatus ? (
        <p
          role="status"
          className="rounded-md border border-success/40 bg-success/10 px-3 py-2 text-[13px] text-ink"
        >
          {rowStatus}
        </p>
      ) : null}

      {rowError ? (
        <p
          role="alert"
          className="rounded-md border border-error/40 bg-error/10 px-3 py-2 text-[14px] text-ink"
        >
          {rowError}
        </p>
      ) : null}

      <div className="flex flex-wrap items-end justify-between gap-4 border-t border-hairline pt-4">
        <form
          aria-label={`Add seats for ${event.name}`}
          onSubmit={handleAddSeats}
          noValidate
          className="flex flex-wrap items-end gap-2"
        >
          <div className="w-40">
            <InputField
              id={`add-seats-${event.id}`}
              label="Additional seats"
              type="number"
              min={1}
              step={1}
              inputMode="numeric"
              value={seatsInput}
              onChange={(e) => {
                setSeatsInput(e.target.value);
                setRowError(null);
              }}
              disabled={addSeatsMutation.isPending}
              placeholder="10"
            />
          </div>
          <Button
            type="submit"
            variant="secondary"
            disabled={addSeatsMutation.isPending}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>
              {addSeatsMutation.isPending ? "Adding..." : "Add seats"}
            </span>
          </Button>
        </form>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            onClick={openEdit}
            disabled={editing}
          >
            <Pencil className="h-4 w-4" aria-hidden="true" />
            <span>Edit metadata</span>
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              setRowError(null);
              setConfirmingDelete(true);
            }}
            disabled={confirmingDelete}
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            <span>Delete event</span>
          </Button>
        </div>
      </div>

      {editing ? (
        <Card surface="white" padding="compact">
          <form
            aria-label="Edit event metadata"
            onSubmit={handleSaveMetadata}
            noValidate
            className="space-y-4"
          >
            <p className="text-title-sm">Edit event metadata</p>
            <div className="grid gap-4 md:grid-cols-2">
              <InputField
                id={`edit-code-${event.id}`}
                label="Event code"
                type="text"
                value={editCode}
                onChange={(e) => setEditCode(e.target.value)}
              />
              <InputField
                id={`edit-name-${event.id}`}
                label="Event name"
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
              />
              <InputField
                id={`edit-venue-${event.id}`}
                label="Venue"
                type="text"
                value={editVenue}
                onChange={(e) => setEditVenue(e.target.value)}
              />
              <SelectField
                id={`edit-category-${event.id}`}
                label="Category"
                value={editCategory}
                onChange={(e) =>
                  setEditCategory(e.target.value as EventCategory)
                }
              >
                {EVENT_CATEGORY_LIST.map((cat) => (
                  <option key={cat.value} value={cat.value}>
                    {cat.label}
                  </option>
                ))}
              </SelectField>
              <InputField
                id={`edit-date-${event.id}`}
                label="Date and time"
                type="datetime-local"
                value={editDateLocal}
                onChange={(e) => setEditDateLocal(e.target.value)}
              />
              <InputField
                id={`edit-price-${event.id}`}
                label="Ticket price"
                type="text"
                inputMode="decimal"
                value={editPrice}
                onChange={(e) => setEditPrice(e.target.value)}
              />
            </div>

            {editError ? (
              <p
                role="alert"
                className="rounded-md border border-error/40 bg-error/10 px-3 py-2 text-[14px] text-ink"
              >
                {editError}
              </p>
            ) : null}

            <div className="flex flex-wrap items-center justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setEditing(false)}
                disabled={updateMutation.isPending}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                disabled={updateMutation.isPending}
              >
                {updateMutation.isPending ? "Saving..." : "Save changes"}
              </Button>
            </div>
          </form>
        </Card>
      ) : null}

      {confirmingDelete ? (
        <ConfirmActionPanel
          title="Delete event"
          description={`Soft-delete "${event.name}"? Events with any confirmed booking cannot be deleted.`}
          confirmLabel="Confirm delete"
          cancelLabel="Cancel"
          pendingLabel="Deleting..."
          isPending={deleteMutation.isPending}
          onCancel={() => setConfirmingDelete(false)}
          onConfirm={() => {
            void handleConfirmDelete();
          }}
        />
      ) : null}
    </Card>
  );
}

/** Administrator event roster, creation form, metadata editor, capacity adder, and soft delete. */
export function AdminEventsWorkspace({ eventsApi }: AdminEventsWorkspaceProps) {
  const rosterQuery = useEventsQuery(eventsApi, { includePast: true });
  const createMutation = useCreateEventMutation(eventsApi);

  const [draft, setDraft] = useState<EventFormDraft>(emptyCreateDraft);
  const [createError, setCreateError] = useState<string | null>(null);
  const [createStatus, setCreateStatus] = useState<string | null>(null);
  const [rosterTab, setRosterTab] = useState<RosterTab>("ALL");
  const [mountNowMs] = useState(() => Date.now());
  const referenceNowMs =
    rosterQuery.dataUpdatedAt > 0 ? rosterQuery.dataUpdatedAt : mountNowMs;

  async function handleCreateSubmit(formEvent: FormEvent) {
    formEvent.preventDefault();
    setCreateError(null);
    setCreateStatus(null);

    const futureIso = parseFutureLocalDate(draft.dateTimeLocal);
    if (!futureIso) {
      setCreateError("Event date and time must be in the future.");
      return;
    }

    const seatsTrimmed = draft.totalSeats.trim();
    if (!/^\d+$/.test(seatsTrimmed)) {
      setCreateError("Total seats must be a positive whole number.");
      return;
    }

    const candidate = {
      eventCode: draft.eventCode.trim(),
      name: draft.name.trim(),
      venue: draft.venue.trim(),
      category: draft.category,
      dateTime: futureIso,
      ticketPrice: draft.ticketPrice.trim(),
      totalSeats: Number(seatsTrimmed),
    };

    const parsed = createEvent.safeParse(candidate);
    if (!parsed.success) {
      setCreateError(
        parsed.error.issues[0]?.message ??
          "Please review the event creation fields.",
      );
      return;
    }

    try {
      await createMutation.mutateAsync(candidate);
      setDraft(emptyCreateDraft);
      setCreateStatus("Event created.");
    } catch (error) {
      setCreateError(getApiErrorMessage(error, "Unable to create event."));
    }
  }

  const allEvents = rosterQuery.data ?? [];
  const filteredEvents = allEvents.filter((item) => {
    if (rosterTab === "ALL") return true;
    const past = new Date(item.dateTime).getTime() <= referenceNowMs;
    return rosterTab === "PAST" ? past : !past;
  });

  return (
    <section aria-label="Event administration" className="space-y-8">
      <Card surface="default" padding="featured" className="space-y-5">
        <div>
          <h2 className="text-display-sm">Create event</h2>
          <p className="mt-1 text-[14px] text-muted">
            Reserve a unique event code, future schedule, canonical price, and
            initial seat capacity.
          </p>
        </div>

        <form
          aria-label="Create event"
          onSubmit={handleCreateSubmit}
          noValidate
          className="space-y-4"
        >
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            <InputField
              id="create-event-code"
              label="Event code"
              type="text"
              value={draft.eventCode}
              onChange={(e) => {
                setDraft((prev) => ({ ...prev, eventCode: e.target.value }));
                setCreateError(null);
              }}
              placeholder="CONF-2026-01"
            />
            <InputField
              id="create-event-name"
              label="Event name"
              type="text"
              value={draft.name}
              onChange={(e) => {
                setDraft((prev) => ({ ...prev, name: e.target.value }));
                setCreateError(null);
              }}
              placeholder="Systems Engineering Summit"
            />
            <InputField
              id="create-event-venue"
              label="Venue"
              type="text"
              value={draft.venue}
              onChange={(e) => {
                setDraft((prev) => ({ ...prev, venue: e.target.value }));
                setCreateError(null);
              }}
              placeholder="Main Hall"
            />
            <SelectField
              id="create-event-category"
              label="Category"
              value={draft.category}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  category: e.target.value as EventCategory,
                }))
              }
            >
              {EVENT_CATEGORY_LIST.map((cat) => (
                <option key={cat.value} value={cat.value}>
                  {cat.label}
                </option>
              ))}
            </SelectField>
            <InputField
              id="create-event-datetime"
              label="Date and time"
              type="datetime-local"
              value={draft.dateTimeLocal}
              onChange={(e) => {
                setDraft((prev) => ({
                  ...prev,
                  dateTimeLocal: e.target.value,
                }));
                setCreateError(null);
              }}
            />
            <div className="grid grid-cols-2 gap-3">
              <InputField
                id="create-event-price"
                label="Ticket price"
                type="text"
                inputMode="decimal"
                value={draft.ticketPrice}
                onChange={(e) => {
                  setDraft((prev) => ({
                    ...prev,
                    ticketPrice: e.target.value,
                  }));
                  setCreateError(null);
                }}
                placeholder="24.50"
              />
              <InputField
                id="create-event-seats"
                label="Total seats"
                type="number"
                min={1}
                step={1}
                inputMode="numeric"
                value={draft.totalSeats}
                onChange={(e) => {
                  setDraft((prev) => ({ ...prev, totalSeats: e.target.value }));
                  setCreateError(null);
                }}
                placeholder="50"
              />
            </div>
          </div>

          {createError ? (
            <p
              role="alert"
              className="rounded-md border border-error/40 bg-error/10 px-3 py-2 text-[14px] text-ink"
            >
              {createError}
            </p>
          ) : null}

          {createStatus ? (
            <p
              role="status"
              className="rounded-md border border-success/40 bg-success/10 px-3 py-2 text-[14px] text-ink"
            >
              {createStatus}
            </p>
          ) : null}

          <div className="flex justify-end">
            <Button
              type="submit"
              variant="primary"
              disabled={createMutation.isPending}
            >
              {createMutation.isPending ? "Creating event..." : "Create event"}
            </Button>
          </div>
        </form>
      </Card>

      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-display-sm">Event roster</h2>
            <p className="text-[14px] text-muted">
              Active upcoming and past events returned by{" "}
              <span className="text-code">includePast=true</span>.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Roster status filter"
            className="inline-flex items-center gap-1 rounded-full border border-hairline bg-surface-soft p-1"
          >
            {(
              [
                { id: "ALL", label: "All" },
                { id: "UPCOMING", label: "Upcoming" },
                { id: "PAST", label: "Past" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={rosterTab === tab.id}
                onClick={() => setRosterTab(tab.id)}
                className={`min-h-[40px] rounded-full px-4 py-2 text-[14px] font-medium leading-none transition-colors ${
                  rosterTab === tab.id
                    ? "bg-ink text-on-primary"
                    : "text-muted active:text-ink"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {rosterQuery.isPending ? (
          <Card surface="default" padding="featured">
            <p role="status" className="text-[14px] font-medium text-muted">
              Loading admin event roster...
            </p>
          </Card>
        ) : rosterQuery.isError ? (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-error/40 bg-error/10 p-6 text-ink"
          >
            <div className="space-y-1">
              <p className="text-title-sm">Could not load admin roster</p>
              <p className="text-[14px] text-body">
                {getApiErrorMessage(
                  rosterQuery.error,
                  "Unable to load events right now.",
                )}
              </p>
            </div>
            <Button
              variant="primary"
              onClick={() => {
                void rosterQuery.refetch();
              }}
            >
              Retry
            </Button>
          </div>
        ) : filteredEvents.length === 0 ? (
          <Card surface="default" padding="featured" className="text-center">
            <p className="text-title-md">No events found</p>
            <p className="mt-1 text-[14px] text-muted">
              Create a new event above or adjust the roster view filter.
            </p>
          </Card>
        ) : (
          <div className="space-y-4">
            {filteredEvents.map((event) => (
              <AdminEventRow
                key={event.id}
                event={event}
                eventsApi={eventsApi}
                isPast={new Date(event.dateTime).getTime() <= referenceNowMs}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
