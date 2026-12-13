import { it } from "vitest";
import { columns } from "./catalog";
it("stores user identity and hash fields", () =>
  columns("users", {
    name: "text",
    email: "text",
    passwordHash: "text",
    role: "Role",
    createdAt: "timestamptz",
  }));
