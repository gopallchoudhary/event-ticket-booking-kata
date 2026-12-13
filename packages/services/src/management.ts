export function canCancel(
  status: "CONFIRMED" | "CANCELLED",
  start: string,
  deleted: boolean,
  at: Date,
) {
  return true;
}
