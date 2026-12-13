import { AuthFailure } from "@repo/services";
import { z } from "zod";

const storageFailureSchema = z.object({
  code: z.string(),
  meta: z
    .object({
      driverAdapterError: z
        .object({ cause: z.object({ kind: z.string() }) })
        .optional(),
    })
    .optional(),
});

const authFailureResponses: Record<
  string,
  { status: number; message: string }
> = {
  INVALID_REFRESH: { status: 401, message: "Invalid refresh credential." },
  EMAIL_TAKEN: { status: 409, message: "Email already registered." },
  INVALID_CREDENTIALS: { status: 401, message: "Invalid credentials." },
};

export function isMalformedJsonError(error: unknown): boolean {
  return (
    error instanceof SyntaxError &&
    "type" in error &&
    error.type === "entity.parse.failed"
  );
}

export function mapAuthFailure(error: unknown) {
  if (!(error instanceof AuthFailure)) return null;
  const mapped = authFailureResponses[error.code];
  return mapped ? { code: error.code, ...mapped } : null;
}

export function mapEventFailure(_error: unknown) {
  return null;
}

export function isStorageUnavailable(error: unknown): boolean {
  const failure = storageFailureSchema.safeParse(error);
  if (!failure.success) return false;
  return (
    ["P1001", "P1002", "P1017", "P2024", "ECONNREFUSED"].includes(
      failure.data.code,
    ) ||
    ["DatabaseNotReachable", "ConnectionClosed", "SocketTimeout"].includes(
      failure.data.meta?.driverAdapterError?.cause.kind ?? "",
    )
  );
}
