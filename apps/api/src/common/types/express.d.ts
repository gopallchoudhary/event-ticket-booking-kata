import type { User } from "@repo/services";

declare global {
  namespace Express {
    interface Locals {
      user?: User;
      validatedQuery?: unknown;
      validatedParams?: unknown;
    }
  }
}
