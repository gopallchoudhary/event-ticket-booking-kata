export type EventCategory =
  "CONCERT" | "CONFERENCE" | "SPORTS" | "THEATRE" | "OTHER";

export type EventRecord = {
  id: string;
  eventCode: string;
  name: string;
  venue: string;
  category: EventCategory;
  dateTime: string;
  ticketPrice: string;
  totalSeats: number;
  seatsAvailable: number;
  createdAt: string;
  updatedAt: string;
};

export type EventFilter = {
  q?: string;
  name?: string;
  venue?: string;
  minPrice?: string;
  maxPrice?: string;
  category?: EventCategory;
  from?: Date;
  to?: Date;
  includePast?: boolean;
};

export type CreateEventData = {
  eventCode: string;
  name: string;
  venue: string;
  category: EventCategory;
  dateTime: Date;
  ticketPrice: string;
  totalSeats: number;
};

export type UpdateEventData = Partial<Omit<CreateEventData, "totalSeats">>;

export type EventClock = () => Date;

export type EventFailureCode =
  | "EVENT_NOT_FOUND"
  | "EVENT_CODE_TAKEN"
  | "EVENT_ALREADY_STARTED"
  | "EVENT_HAS_CONFIRMED_BOOKINGS"
  | "VALIDATION_ERROR";

export class EventFailure extends Error {
  constructor(
    readonly code: EventFailureCode,
    message: string = code,
  ) {
    super(message);
  }
}

export interface EventRepository {
  list(filter: EventFilter): Promise<EventRecord[]>;
  findById(id: string): Promise<EventRecord | null>;
  create(data: CreateEventData): Promise<EventRecord>;
  update(id: string, data: UpdateEventData): Promise<EventRecord>;
  addSeats(id: string, quantity: number): Promise<EventRecord>;
  softDelete(id: string): Promise<void>;
}

export interface EventService {
  list(filter: EventFilter): Promise<EventRecord[]>;
  getById(id: string): Promise<EventRecord>;
  create(data: CreateEventData): Promise<EventRecord>;
  update(id: string, data: UpdateEventData): Promise<EventRecord>;
  addSeats(id: string, quantity: number): Promise<EventRecord>;
  remove(id: string): Promise<void>;
}

export class EventsManagement implements EventService {
  constructor(
    private readonly repo: EventRepository,
    private readonly clock: EventClock = () => new Date(),
  ) {}

  private assertFutureDate(dateTime: Date): void {
    if (dateTime.getTime() <= this.clock().getTime()) {
      throw new EventFailure(
        "VALIDATION_ERROR",
        "Event dateTime must be in the future.",
      );
    }
  }

  async list(filter: EventFilter): Promise<EventRecord[]> {
    return this.repo.list(filter);
  }

  async getById(id: string): Promise<EventRecord> {
    const event = await this.repo.findById(id);
    if (!event) {
      throw new EventFailure("EVENT_NOT_FOUND", "Event not found.");
    }
    return event;
  }

  async create(data: CreateEventData): Promise<EventRecord> {
    this.assertFutureDate(data.dateTime);
    return this.repo.create(data);
  }

  async update(id: string, data: UpdateEventData): Promise<EventRecord> {
    if (data.dateTime !== undefined) {
      this.assertFutureDate(data.dateTime);
    }
    return this.repo.update(id, data);
  }

  async addSeats(id: string, quantity: number): Promise<EventRecord> {
    if (!Number.isInteger(quantity) || quantity < 1) {
      throw new EventFailure(
        "VALIDATION_ERROR",
        "Seat quantity must be a positive integer.",
      );
    }
    return this.repo.addSeats(id, quantity);
  }

  async remove(id: string): Promise<void> {
    return this.repo.softDelete(id);
  }
}
