import cors from "cors";

export function createCors(origin: string, methods: string[]) {
  void origin;
  void methods;
  return (_req: unknown, _res: unknown, next: () => void) => next();
}

export function createAuthCors(origin: string) {
  return cors({
    origin: (requestOrigin, allow) => allow(null, requestOrigin === origin),
    credentials: true,
    methods: ["GET", "POST"],
    allowedHeaders: ["Content-Type", "X-CSRF-Protection"],
  });
}
