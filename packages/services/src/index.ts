export interface DatabaseProbe {
  check(): Promise<void>;
}
export interface Availability {
  ready(): Promise<boolean>;
}
export class AvailabilityService implements Availability {
  constructor(private readonly probe?: DatabaseProbe) {}
  async ready() {
    return !!this.probe;
  }
}
