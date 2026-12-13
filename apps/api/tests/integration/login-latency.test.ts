import { createConnection, createServer } from "node:net";
import { once } from "node:events";
import { createClient } from "@repo/db";
import request from "supertest";
import { expect, it } from "vitest";
import { createApp } from "../../src/app";
import { account, withAccount } from "./auth-fixture";
import { testUrl } from "./fixtures";

it("signs a USER in when a fresh PostgreSQL connection takes 1.6 seconds", async () => {
  const data = account();
  const settings = { origin: "http://localhost:5173", secret: "a".repeat(64) };
  const headers = { Origin: settings.origin, "X-CSRF-Protection": "1" };
  await withAccount(data, async (db) => {
    await request(createApp(undefined, settings, db))
      .post("/api/auth/register")
      .set(headers)
      .send(data)
      .expect(201);

    // Delay only the handshake, forwarding traffic to the verified test database.
    const target = new URL(testUrl);
    const port = Number(target.port);
    const proxy = createServer((client) => {
      const server = createConnection(port, target.hostname);
      const timer = setTimeout(() => client.pipe(server).pipe(client), 1600);
      client.on("error", () => server.destroy());
      server.on("error", () => client.destroy());
      client.on("close", () => {
        clearTimeout(timer);
        server.destroy();
      });
    });
    proxy.listen(0, target.hostname);
    await once(proxy, "listening");
    try {
      const address = proxy.address();
      if (!address || typeof address === "string") throw Error("Missing port");
      target.port = String(address.port);
      const slow = createClient(target.href);
      try {
        const result = await request(createApp(undefined, settings, slow))
          .post("/api/auth/login")
          .set(headers)
          .send({ email: data.email, password: data.password });
        expect(result.status).toBe(200);
        expect(result.body.role).toBe("USER");
        expect(result.headers["set-cookie"]).toHaveLength(2);
        expect(
          await db.session.count({ where: { user: { email: data.email } } }),
        ).toBe(1);
      } finally {
        await slow.$disconnect();
      }
    } finally {
      proxy.close();
    }
  });
}, 15000);
