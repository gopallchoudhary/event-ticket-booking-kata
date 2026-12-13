export const authKeys = {
  me: ["auth", "me"] as const,
};

export const eventKeys = {
  all: ["events"] as const,
  listParams: (params: Record<string, string> = {}) =>
    ["events", "list", params] as const,
  detail: (id: string) => ["events", "detail", id] as const,
};

export const bookingKeys = {
  all: ["bookings"] as const,
  me: ["bookings", "me"] as const,
};
