import type { Router } from "express";
import type { DatabaseClient } from "@repo/db";
import { Bookings, type SessionService } from "@repo/services";
import { PrismaBookings } from "@repo/repositories";
import { createDbWrite } from "../../common/utils/db-write";
import { BookingController } from "./booking.controller";
import { createBookingRoutes } from "./booking.routes";
export function createBookingModule(
  db?: DatabaseClient,
  origin?: string,
  sessions?: SessionService,
): Router {
  const controller = db
    ? new BookingController(
        new Bookings(new PrismaBookings(createDbWrite(db, "booking"))),
      )
    : undefined;
  return createBookingRoutes(controller, origin, sessions);
}
