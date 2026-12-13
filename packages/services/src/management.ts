export function canCancel(
  status: "CONFIRMED" | "CANCELLED",
  start: string,
  deleted: boolean,
  at: Date,
) {
  return status === "CONFIRMED" && !deleted && Date.parse(start) > at.getTime();
}
