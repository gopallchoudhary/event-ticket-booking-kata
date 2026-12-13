import cors from "cors";

export function createAuthCors(origin: string) {
  return cors({
    origin: (requestOrigin, allow) => allow(null, requestOrigin === origin),
    credentials: true,
    methods: ["GET", "POST"],
    allowedHeaders: ["Content-Type", "X-CSRF-Protection"],
  });
}
