import { createHash, randomBytes, randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";
import { z } from "zod";

const claims = z.object({
  sub: z.uuid(),
  sid: z.uuid(),
  jti: z.uuid(),
  purpose: z.literal("access"),
  iss: z.literal("ticket-api"),
  aud: z.literal("ticket-web"),
  exp: z.number().int(),
  iat: z.number().int(),
});

export function digest(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export class Tokens {
  constructor(
    private readonly secret: string,
    private readonly random = () => randomBytes(32).toString("base64url"),
  ) {}

  read(value: unknown, now = Math.floor(Date.now() / 1000)) {
    if (typeof value !== "string") return null;
    try {
      const parsed = claims.safeParse(
        jwt.verify(value, Buffer.from(this.secret, "hex"), {
          algorithms: ["HS256"],
          clockTimestamp: now,
          issuer: "ticket-api",
          audience: "ticket-web",
        }),
      );
      if (!parsed.success) return null;
      const { sub, sid, iat, exp } = parsed.data;
      return iat <= now && exp <= iat + 900 ? { sub, sid } : null;
    } catch (error) {
      if (error instanceof jwt.TokenExpiredError) return undefined;
      return null;
    }
  }

  digest(value: unknown) {
    return typeof value === "string" && /^[\w-]{43}$/.test(value)
      ? digest(value)
      : null;
  }

  replacement() {
    const refresh = this.random();
    return {
      hash: digest(refresh),
      issue: (sub: string, sid: string, now: number, end: number) =>
        this.issue(sub, sid, now, end, refresh),
    };
  }

  issue(
    sub: string,
    sid: string,
    now: number,
    end: number,
    refresh = this.random(),
  ) {
    const access = jwt.sign(
      { sub, sid, iat: now, exp: Math.min(end, now + 900), purpose: "access" },
      Buffer.from(this.secret, "hex"),
      {
        algorithm: "HS256",
        issuer: "ticket-api",
        audience: "ticket-web",
        jwtid: randomUUID(),
      },
    );
    return { access, refresh, hash: digest(refresh), now, end };
  }
}
