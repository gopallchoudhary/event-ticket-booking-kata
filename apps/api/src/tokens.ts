export class Tokens {
  constructor(private readonly secret: string) {}
  issue(sub: string, sid: string, now: number, end: number) {
    return { access: "", refresh: "", hash: "" };
  }
}
