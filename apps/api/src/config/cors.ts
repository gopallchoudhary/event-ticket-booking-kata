import cors from "cors";

export function createCors(origin: string, methods: string[]) {
  return cors({
    origin: (requestOrigin, allow) => allow(null, requestOrigin === origin),
    credentials: true,
    methods,
    allowedHeaders: ["Content-Type", "X-CSRF-Protection"],
  });
}

export function createAuthCors(origin: string) {
  return createCors(origin, ["GET", "POST"]);
}
