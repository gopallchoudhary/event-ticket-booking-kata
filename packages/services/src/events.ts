export type EventCategory =
  | "CONCERT"
  | "CONFERENCE"
  | "SPORTS"
  | "THEATRE"
  | "OTHER";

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
    message = code,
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
  ) {
    void this.repo;
    void this.clock;
  }

  async list(_filter: EventFilter): Promise<EventRecord[]> {
    throw new Error("Not implemented");
  }

  async getById(_id: string): Promise<EventRecord> {
    throw new Error("Not implemented");
  }

  async create(_data: CreateEventData): Promise<EventRecord> {
    throw new Error("Not implemented");
  }

  async update(_id: string, _data: UpdateEventData): Promise<EventRecord> {
    throw new Error("Not implemented");
  }

  async addSeats(_id: string, _quantity: number): Promise<EventRecord> {
    throw new Error("Not implemented");
  }

  async remove(_id: string): Promise<void> {
    throw new Error("Not implemented");
  }
}
