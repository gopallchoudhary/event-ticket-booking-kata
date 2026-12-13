export type User = {
  id: string;
  name: string;
  email: string;
  role: "USER" | "ADMIN";
};
export type Registration = { name: string; email: string; password: string };
export interface UserRepository {
  find(email: string): Promise<(User & { passwordHash: string }) | null>;
  create(data: Omit<User, "id"> & { passwordHash: string }): Promise<User>;
}
export interface Passwords {
  compare(password: string, hash: string): Promise<boolean>;
  hash(value: string): Promise<string>;
}
export interface AuthService {
  verify(data: Omit<Registration, "name">): Promise<User>;
  register(data: Registration): Promise<User>;
}
export class Authentication implements AuthService {
  constructor(
    private readonly users: UserRepository,
    private readonly passwords: Passwords,
  ) {}
  async verify(data: Omit<Registration, "name">) {
    const user = await this.users.find(data.email);
    const valid = await this.passwords.compare(
      data.password,
      user?.passwordHash ??
        "$2b$12$LqcoxwAjYInUCD/.V8ASTeulDIJG9EduKWwBPe5Q/kT/e3/tcO0GW",
    );
    if (!user || !valid) throw new AuthFailure("INVALID_CREDENTIALS");
    return { id: user.id, name: user.name, email: user.email, role: user.role };
  }
  async register(data: Registration): Promise<User> {
    const { name, email, password } = data;
    return this.users.create({
      name,
      email,
      passwordHash: await this.passwords.hash(password),
      role: "USER",
    });
  }
}
export class AuthFailure extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}
export type Pair = {
  hash: string;
  now: number;
  end: number;
  access: string;
  refresh: string;
};
export interface Issuer {
  digest(value: unknown): string | null;
  replacement(): Replacement;
  read(value: unknown): { sub: string; sid: string } | null | undefined;
  issue(sub: string, sid: string, now: number, end: number): Pair;
}
export type Replacement = {
  hash: string;
  issue: (sub: string, sid: string, now: number, end: number) => Pair;
};
export type Renewal = { user: User; pair: Pair };
export type RotationResult =
  ({ status: "rotated" } & Renewal) | { status: "reused" | "invalid" };
export interface SessionRepository {
  revoke(
    proof: { sub: string; sid: string } | { hash: string },
  ): Promise<boolean>;
  rotate(hash: string, next: Replacement): Promise<RotationResult>;
  active(sub: string, sid: string): Promise<User | null>;
  start(user: User, tokens: Issuer): Promise<Pair>;
}
export interface SessionService {
  logout(access: unknown, refresh: unknown): Promise<boolean>;
  refresh(value: unknown): Promise<Renewal>;
  identify(value: unknown): Promise<User | null>;
  login(user: User): Promise<Pair>;
}
export class Sessions implements SessionService {
  constructor(
    private readonly repo: SessionRepository,
    private readonly tokens: Issuer,
  ) {}
  async logout(access: unknown, refresh: unknown) {
    const identity = this.tokens.read(access);
    if (identity) return this.repo.revoke(identity);
    if (access !== undefined && identity === null) return false;
    const hash = this.tokens.digest(refresh);
    return hash ? this.repo.revoke({ hash }) : false;
  }
  async refresh(value: unknown): Promise<Renewal> {
    const hash = this.tokens.digest(value);
    if (!hash) throw new AuthFailure("INVALID_REFRESH");
    const result = await this.repo.rotate(hash, this.tokens.replacement());
    if (result.status !== "rotated") throw new AuthFailure("INVALID_REFRESH");
    return { user: result.user, pair: result.pair };
  }
  async identify(value: unknown) {
    const identity = this.tokens.read(value);
    return identity ? this.repo.active(identity.sub, identity.sid) : null;
  }
  login(user: User) {
    return this.repo.start(user, this.tokens);
  }
}
