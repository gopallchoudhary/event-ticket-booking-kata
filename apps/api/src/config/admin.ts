import { registration } from "@repo/contracts";

export function adminInput(input: NodeJS.ProcessEnv) {
  const result = registration.safeParse({
    name: input.ADMIN_NAME,
    email: input.ADMIN_EMAIL,
    password: input.ADMIN_PASSWORD,
  });
  if ((input.NODE_ENV ?? "development") !== "development" || !result.success) {
    throw Error("Invalid admin settings");
  }
  return result.data;
}
