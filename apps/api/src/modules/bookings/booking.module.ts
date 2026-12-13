import { ManagementController } from "./management.controller";
import { BookingManagement, Cancellations } from "@repo/services";
import { PrismaManagement, PrismaCancellations } from "@repo/repositories";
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

import { createSessionsService } from "../auth/auth.module";
import { managementRoutes } from "./management.routes";
export function createManagementModule(
  db?: DatabaseClient,
  auth?: { origin: string; secret: string },
): Router {
  const controller = db
    ? new ManagementController(
        new BookingManagement(new PrismaManagement(db)),
        new Cancellations(
          new PrismaCancellations(createDbWrite(db, "booking")),
        ),
      )
    : undefined;
  return managementRoutes(
    auth?.origin,
    controller,
    db && auth ? createSessionsService(auth.secret, db) : undefined,
  );
}
