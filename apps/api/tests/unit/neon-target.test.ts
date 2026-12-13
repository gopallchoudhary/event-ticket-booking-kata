import { expect, it } from "vitest";
import { checkNeonTarget } from "../../scripts/neon-target";

const direct =
  "postgresql://admin:fake@ep-example.c-9.us-east-2.aws.neon.tech/tickets?sslmode=require&channel_binding=require";
const pooled = direct.replace("ep-example", "ep-example-pooler");

it("accepts the two TLS endpoints with separate database roles", () => {
  expect(checkNeonTarget(direct, pooled.replace("admin", "app"))).toBe(true);
});

it.each([
  [pooled, direct],
  [direct, direct],
  [direct, pooled.replace("tickets", "other")],
  [direct, pooled.replace("example", "other")],
  [direct.replace("require", "disable"), pooled],
  [direct, pooled + "&sslmode=disable"],
  [direct + "&host=other", pooled],
  [
    direct.replace("neon.tech", "example.org"),
    pooled.replace("neon.tech", "example.org"),
  ],
  ["invalid", pooled],
  [direct, ""],
])("refuses unsafe migration settings #%#", (migration, runtime) => {
  expect(checkNeonTarget(migration, runtime)).toBe(false);
});
