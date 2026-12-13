import {
  eventDto,
  eventListResponse,
  type EventListQuery,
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
}
