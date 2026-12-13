import { randomUUID } from "node:crypto";
import {
  type Replacement,
  type RotationResult,
  type Issuer,
  type SessionRepository,
  AuthFailure,
  type UserRepository,
  type User,
} from "@repo/services";
import type { DatabaseClient } from "@repo/db";
export class PrismaUsers implements UserRepository {
  constructor(
    private readonly db: Pick<DatabaseClient, "$queryRaw">,
    private readonly write: Write,
  ) {}
  async find(email: string) {
    const [user] = await this.db.$queryRaw<
      (User & { passwordHash: string })[]
    >`SELECT id,name,email,role::text,"passwordHash" FROM users WHERE lower(btrim(email))=lower(btrim(${email}))`;
    return user ?? null;
  }
  async create(data: Omit<User, "id"> & { passwordHash: string }) {
    const [user] = await this.write(
      (tx) => tx.$queryRaw<
        User[]
      >`INSERT INTO users(name,email,"passwordHash",role)
VALUES (${data.name},${data.email},${data.passwordHash},${data.role}::"Role")
ON CONFLICT (lower(btrim(email))) DO NOTHING RETURNING id,name,email,role::text`,
    );
    if (!user) throw new AuthFailure("EMAIL_TAKEN");
    return user;
  }
}
export type Tx = Pick<DatabaseClient, "user" | "session" | "$queryRaw">;
export type Write = <T>(work: (tx: Tx) => Promise<T>) => Promise<T>;
export class PrismaSessions implements SessionRepository {
  constructor(private readonly write: Write) {}
  revoke(proof: { sub: string; sid: string } | { hash: string }) {
    return this.write(async (tx) => {
      const [locked] =
        "hash" in proof
          ? await tx.$queryRaw<
              { id: string }[]
            >`SELECT id FROM sessions WHERE "refreshTokenHash"=${proof.hash} FOR UPDATE`
          : await tx.$queryRaw<
              { id: string }[]
            >`SELECT id FROM sessions WHERE id=${proof.sid}::uuid AND "userId"=${proof.sub}::uuid FOR UPDATE`;
      if (!locked) return false;
      const rows = await tx.$queryRaw<
        { id: string }[]
      >`UPDATE sessions SET "revokedAt"=clock_timestamp() WHERE id=${locked.id}::uuid AND "revokedAt" IS NULL AND "expiresAt">clock_timestamp() RETURNING id`;
      return rows.length === 1;
    });
  }
  rotate(hash: string, next: Replacement): Promise<RotationResult> {
    return this.write(async (tx) => {
      // Lock the session matching either the active or any retired refresh digest.
      // Under Read Committed, a waiter blocked on the old active hash re-evaluates
      // this predicate after commit and still matches via retiredRefreshTokenHashes.
      const [locked] = await tx.$queryRaw<
        { id: string; refreshTokenHash: string }[]
      >`SELECT id,"refreshTokenHash" FROM sessions WHERE "refreshTokenHash"=${hash} OR ${hash}=ANY("retiredRefreshTokenHashes") FOR UPDATE`;
      if (!locked) return { status: "invalid" };
      if (locked.refreshTokenHash !== hash) {
        await tx.$queryRaw`UPDATE sessions SET "revokedAt"=COALESCE("revokedAt",clock_timestamp()) WHERE id=${locked.id}::uuid`;
        return { status: "reused" };
      }
      const [row] = await tx.$queryRaw<
        (User & { sid: string; now: number; end: number })[]
      >`
UPDATE sessions s SET "refreshTokenHash"=${next.hash},
"retiredRefreshTokenHashes"=array_append(s."retiredRefreshTokenHashes",${hash})
FROM users u WHERE s."userId"=u.id AND s.id=${locked.id}::uuid AND s."refreshTokenHash"=${hash}
AND s."revokedAt" IS NULL AND s."expiresAt">clock_timestamp()
RETURNING u.id,u.name,u.email,u.role::text,s.id AS sid,
floor(extract(epoch FROM clock_timestamp()))::int AS now,
floor(extract(epoch FROM s."expiresAt"))::int AS "end"`;
      if (!row) return { status: "invalid" };
      const { sid, now, end, ...user } = row;
      if (now >= end) throw new AuthFailure("INVALID_REFRESH");
      return {
        status: "rotated",
        user,
        pair: next.issue(user.id, sid, now, end),
      };
    });
  }
  active(sub: string, sid: string) {
    return this.write(async (tx) => {
      const [user] = await tx.$queryRaw<
        User[]
      >`SELECT u.id,u.name,u.email,u.role::text FROM users u JOIN sessions s ON s."userId"=u.id
WHERE s.id=${sid}::uuid AND u.id=${sub}::uuid AND s."revokedAt" IS NULL AND s."expiresAt">clock_timestamp()`;
      return user ?? null;
    });
  }
  start(user: User, tokens: Issuer) {
    return this.write(async (tx) => {
      const id = randomUUID(),
        now = Math.floor(Date.now() / 1000),
        end = now + 604800;
      const pair = tokens.issue(user.id, id, now, end);
      await tx.session.create({
        data: {
          id,
          userId: user.id,
          refreshTokenHash: pair.hash,
          createdAt: new Date(now * 1000),
          expiresAt: new Date(end * 1000),
        },
      });
      return pair;
    });
  }
}
