import jwt from "jsonwebtoken";
import { randomBytes, randomUUID, createHash } from "node:crypto";
export function digest(token: string) {
  return createHash("sha256").update(token).digest("hex");
}
export class Tokens {
  read(value: string, now: number) {
    return null;
  }
  constructor(
    private readonly secret: string,
    private readonly random = () => randomBytes(32).toString("base64url"),
  ) {}
  issue(sub: string, sid: string, now: number, end: number) {
    const refresh = this.random();
    const access = jwt.sign(
      { sub, sid, iat: now, exp: now + 900, purpose: "access" },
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
