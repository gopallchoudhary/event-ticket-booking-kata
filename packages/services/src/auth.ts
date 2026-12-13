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
  register(data: Registration): Promise<User>;
}
export class Authentication implements AuthService {
  constructor(
    private readonly users: UserRepository,
    private readonly passwords: Passwords,
  ) {}
  async verify(data: Omit<Registration, "name">) {
    return null;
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
