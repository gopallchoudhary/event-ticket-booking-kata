export interface DatabaseProbe {
  check(): Promise<void>;
}
export interface Availability {
  ready(): Promise<boolean>;
}
export class AvailabilityService implements Availability {
  constructor(private readonly probe?: DatabaseProbe) {}
  async ready() {
    if (!this.probe) return false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<boolean>((resolve) => {
      timer = setTimeout(() => resolve(false), 2000);
    });
    try {
      return await Promise.race([this.probe.check().then(() => true), timeout]);
    } catch {
      return false;
    } finally {
      clearTimeout(timer);
    }
  }
}
export * from "./auth";
export * from "./events";

export * from "./bookings";

export * from "./management";
