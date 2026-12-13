import { createClient, identitySql } from "@repo/db";
import { it, expect } from "vitest";
import { checkIdentity, type Identity } from "../../src/config/database-target";
import { id, testUrl, withFixture } from "./fixtures";

it("reads the committed booking graph and offset instants on another connection", async () => {
  const writer = createClient(testUrl),
    reader = createClient(testUrl);
  const run = id(),
    second = id(),
    instant = new Date("2031-04-03T09:30:00+05:30");
  try {
    await withFixture(run, () =>
      withFixture(second, async () => {
        await writer.$transaction(async (tx) => {
          const [identity] = await tx.$queryRawUnsafe<Identity[]>(identitySql);
          checkIdentity("test", identity!);
          await tx.user.create({
            data: {
              id: run,
              name: "fixture",
              email: run,
              passwordHash: "marker",
              sessions: {
                create: [run, second].map((id) => ({
                  id,
                  refreshTokenHash: id,
                  expiresAt: instant,
                })),
              },
            },
          });
          await tx.event.create({
            data: {
              id: run,
              eventCode: run,
              name: "fixture",
              venue: "fixture",
              category: "SPORTS",
              dateTime: instant,
              ticketPrice: "19.99",
              totalSeats: 4,
              seatsAvailable: 1,
            },
          });
          await tx.booking.create({
            data: {
              id: run,
              userId: run,
              eventId: run,
              tickets: 3,
              ticketUnitPrice: "19.99",
              totalPrice: "59.97",
              status: "CONFIRMED",
              idempotencyKey: run,
              bookedAt: instant,
            },
          });
        });
        const result = await reader.booking.findUniqueOrThrow({
          where: { id: run },
          include: { event: true, user: { include: { sessions: true } } },
        });
        const utc = new Date("2031-04-03T04:00:00Z");
        expect(result).toMatchObject({
          id: run,
          bookedAt: utc,
          event: { id: run, dateTime: utc },
          user: { id: run },
        });
        expect(result.totalPrice.toString()).toBe("59.97");
        expect(
          result.user.sessions.map(({ id, userId, expiresAt }) => ({
            id,
            userId,
            expiresAt,
          })),
        ).toEqual(
          expect.arrayContaining(
            [run, second].map((id) => ({ id, userId: run, expiresAt: utc })),
          ),
        );
      }),
    );
  } finally {
    await Promise.all([reader.$disconnect(), writer.$disconnect()]);
  }
}, 10000);
