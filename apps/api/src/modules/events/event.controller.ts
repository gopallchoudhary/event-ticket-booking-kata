import {
  type AddSeatsInput,
  type CreateEventInput,
  eventDto,
  type EventListQuery,
  eventListResponse,
  type UpdateEventInput,
} from "@repo/contracts";
import type { EventService } from "@repo/services";
import type { RequestHandler } from "express";

export class EventController {
  constructor(private readonly service: EventService) {}

  list: RequestHandler = async (_req, res) => {
    const filter = res.locals.validatedQuery as EventListQuery;
    const events = await this.service.list(filter);
    res.json(eventListResponse.parse({ events }));
  };

  getById: RequestHandler = async (_req, res) => {
    const { id } = res.locals.validatedParams as { id: string };
    const event = await this.service.getById(id);
    res.json(eventDto.parse(event));
  };

  create: RequestHandler<Record<string, string>, unknown, CreateEventInput> =
    async (req, res) => {
      const event = await this.service.create(req.body);
      res.status(201).json(eventDto.parse(event));
    };

  update: RequestHandler<Record<string, string>, unknown, UpdateEventInput> =
    async (req, res) => {
      const { id } = res.locals.validatedParams as { id: string };
      const event = await this.service.update(id, req.body);
      res.json(eventDto.parse(event));
    };

  addSeats: RequestHandler<Record<string, string>, unknown, AddSeatsInput> =
    async (req, res) => {
      const { id } = res.locals.validatedParams as { id: string };
      const event = await this.service.addSeats(id, req.body.quantity);
      res.json(eventDto.parse(event));
    };

  remove: RequestHandler = async (_req, res) => {
    const { id } = res.locals.validatedParams as { id: string };
    await this.service.remove(id);
    res.status(204).end();
  };
}
