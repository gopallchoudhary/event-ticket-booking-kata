import type { DatabaseClient } from "@repo/db";
import type {
  CreateEventData,
  EventRecord,
  EventRepository,
  EventFilter,
  UpdateEventData,
} from "@repo/services";
import type { Write } from "./tx";

export class PrismaEvents implements EventRepository {
  constructor(
    private readonly db: Pick<DatabaseClient, "$queryRaw">,
    private readonly write: Write,
  ) {
    void this.db;
    void this.write;
  }

  async list(_filter: EventFilter): Promise<EventRecord[]> {
    throw new Error("Not implemented");
  }

  async findById(_id: string): Promise<EventRecord | null> {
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

  async softDelete(_id: string): Promise<void> {
    throw new Error("Not implemented");
  }
}
